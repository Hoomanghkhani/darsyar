// The sync boundary deliberately excludes local file metadata, blobs, and live exams.
export function snapshot(state) {
  const out = {
    reading: state?.reading ?? {},
    favorites: state?.favorites ?? [],
    history: state?.history ?? []
  }
  if (state?.cards && Object.keys(state.cards).length) out.cards = state.cards
  if (state?.customCards && state.customCards.length) out.customCards = state.customCards
  if (state?.planner && typeof state.planner === 'object' && Object.keys(state.planner).length) out.planner = state.planner
  return structuredClone(out)
}

const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0
const canonical = value => JSON.stringify(value, (_,v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key => [key,v[key]]))
    : v)

function same(a,b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b,k) && same(a[k],b[k]))
}

// Absent means deleted only when the key existed in the last acknowledged base.
function fields(base = {}, left = {}, right = {}, conflict) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  const get = (record,key) => Object.hasOwn(record,key) ? record[key] : undefined
  const entries = []
  for (const key of [...keys].sort()) {
    const b = get(base,key), l = get(left,key), r = get(right,key)
    let value
    if (same(l,r) || same(r,b)) value = l
    else if (same(l,b)) value = r
    else value = conflict(b,l,r)
    if (value !== undefined) entries.push([key,value])
  }
  return Object.fromEntries(entries)
}

function membership(base = [], left = [], right = []) {
  const b = new Set(base), l = new Set(left), r = new Set(right)
  return [...new Set([...left,...right])]
    .filter(id => !b.has(id) || (l.has(id) && r.has(id)))
    .sort(compare)
}

const separator = '\n\n── نسخهٔ دیگر ──\n\n'
function notes(_,left,right) {
  if (left === undefined || right === undefined) return left ?? right
  // Replaying the same offline edit after a lost response must not duplicate it.
  const variants = new Set([...left.split(separator), ...right.split(separator)])
  return [...variants].sort().join(separator)
}

function strokes(base = [], left = [], right = []) {
  // Keep old ink in drawing order. Erasing a stroke on either device is intentional.
  const previous = new Set(base.map(canonical))
  const l = new Set(left.map(canonical)), r = new Set(right.map(canonical))
  const result = base.filter(stroke => {
    const key = canonical(stroke)
    return l.has(key) && r.has(key)
  })
  const additions = new Set([...l,...r].filter(key => !previous.has(key)))
  for (const key of [...additions].sort()) result.push(JSON.parse(key))
  return result.length ? result : undefined
}

function latest(_,left,right) {
  if (left === undefined || right === undefined) return left ?? right
  const order = compare(left.finished,right.finished) || compare(canonical(left),canonical(right))
  return order > 0 ? left : right
}

function latestCard(_, left, right) {
  if (left === undefined || right === undefined) return left ?? right
  const order = compare(left.updated ?? 0, right.updated ?? 0) || compare(canonical(left), canonical(right))
  return order > 0 ? left : right
}

function latestCustom(_, left, right) {
  if (left === undefined || right === undefined) return left ?? right
  const order = compare(left.deleted ? 1 : 0, right.deleted ? 1 : 0)
    || compare(left.created ?? 0, right.created ?? 0)
    || compare(canonical(left), canonical(right))
  return order > 0 ? left : right
}

function latestNum(_, left, right) {
  if (left === undefined || right === undefined) return left ?? right
  return Math.max(left, right)
}

function mergePlanner(b, l, r) {
  if (!b && !l && !r) return undefined
  const base = b || {}, left = l || {}, right = r || {}
  const settings = p => {
    const out = {}
    for (const k of ['track', 'startDate', 'dailyHours']) if (p[k] !== undefined) out[k] = p[k]
    return out
  }
  const newer = compare(left.updated ?? 0, right.updated ?? 0)
  const merged = fields(settings(base), settings(left), settings(right), (_, x, y) => {
    if (x === undefined || y === undefined) return x ?? y
    return (newer || compare(x, y)) > 0 ? x : y
  })
  const done = fields(base.done, left.done, right.done, latestNum)
  const skipped = fields(base.skipped, left.skipped, right.skipped, latestNum)
  const progress = fields(base.progress, left.progress, right.progress, latestNum)
  const customMap = fields(byId(base.custom), byId(left.custom), byId(right.custom), latestCustom)
  const custom = Object.values(customMap).sort((a, c) => (c.created ?? 0) - (a.created ?? 0) || compare(a.id, c.id))
  if (Object.keys(done).length) merged.done = done
  if (Object.keys(skipped).length) merged.skipped = skipped
  if (Object.keys(progress).length) merged.progress = progress
  if (custom.length) merged.custom = custom
  const updated = Math.max(base.updated ?? 0, left.updated ?? 0, right.updated ?? 0)
  if (updated > 0 || left.updated !== undefined || right.updated !== undefined) merged.updated = updated
  return Object.keys(merged).length ? merged : undefined
}

const byId = rows => Object.fromEntries((rows || []).map(row => [row.id,row]))

export function merge(base, local, remote) {
  let conflicts = 0
  const counted = resolve => (...args) => {
    conflicts++
    return resolve(...args)
  }
  function book(b = {}, l, r) {
    if (!l || !r) {
      conflicts++
      return l ?? r
    }
    const metadata = ({notes,marks,bookmarks,...rest}) => rest
    // A book's timestamp records opening it, not editing an annotation.
    const newer = compare(l.time ?? 0,r.time ?? 0)
    const progress = fields(metadata(b),metadata(l),metadata(r), (_,x,y) => {
      if (x === undefined || y === undefined) return x ?? y
      return (newer || compare(x,y)) > 0 ? x : y
    })
    // A replay from a device with a slower clock must not regress the winning timestamp.
    if (l.time != null && r.time != null) progress.time = Math.max(l.time,r.time)
    return {
      ...progress,
      notes: fields(b.notes,l.notes,r.notes,counted(notes)),
      marks: fields(b.marks,l.marks,r.marks,counted(strokes)),
      bookmarks: membership(b.bookmarks,l.bookmarks,r.bookmarks)
    }
  }
  const reading = fields(base?.reading,local?.reading,remote?.reading,book)
  const favorites = membership(base?.favorites,local?.favorites,remote?.favorites)
  const attempts = fields(byId(base?.history),byId(local?.history),byId(remote?.history),counted(latest))
  const history = Object.values(attempts).sort((a,b) => b.finished-a.finished || compare(a.id,b.id))
  const cards = fields(base?.cards, local?.cards, remote?.cards, latestCard)
  const mergedCustom = fields(byId(base?.customCards), byId(local?.customCards), byId(remote?.customCards), latestCustom)
  const customCards = Object.values(mergedCustom).sort((a,b) => (b.created ?? 0) - (a.created ?? 0) || compare(a.id, b.id))
  const planner = mergePlanner(base?.planner, local?.planner, remote?.planner)
  return { data:snapshot({reading,favorites,history,cards,customCards,planner}), conflicts }
}
