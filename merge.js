// The sync boundary deliberately excludes local file metadata, blobs, and live exams.
export function snapshot(state) {
  return structuredClone({
    reading: state?.reading ?? {},
    favorites: state?.favorites ?? [],
    history: state?.history ?? []
  })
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
  return { data:snapshot({reading,favorites,history}), conflicts }
}
