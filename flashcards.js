import {catalog,save,state} from './data.js'
import {$,$$,confirmBox,esc,fa,icon,modal,norm,option,toast} from './ui.js'

const DAY = 24 * 60 * 60 * 1000
const ALLOWED_TAGS = new Set(['DIV','B','STRONG','I','EM','BR','CODE','SPAN','P','UL','LI'])
const SUBJECT_LIST = [
  'مبانی برنامه‌سازی','ساختمان داده و طراحی الگوریتم','سیستم‌عامل','مدار منطقی',
  'معماری کامپیوتر','پایگاه داده','شبکه‌های کامپیوتری','هوش مصنوعی',
  'مهندسی نرم‌افزار','نظریه زبان‌ها و ماشین‌ها','اصول و مبانی مدیریت',
  'ریاضیات گسسته','آمار و احتمال مهندسی','ریاضی عمومی','جبر خطی','زبان انگلیسی','عمومی'
]

let studySession = null
let activeSubject = 'همه'
let searchQuery = ''
let browseDeck = null
let keyHandler = null

function cleanMath(str){
  return str
    .replace(/\$\\ln\s+([^$]+)\$/g, '<code dir="ltr">ln($1)</code>')
    .replace(/\$([^$]+)\\times\s*2\^([^$]+)\$/g, '<code dir="ltr">$1 × 2^$2</code>')
    .replace(/\$([^$]+)\$/g, '<code dir="ltr">$1</code>')
}

function sanitizeCardHtml(raw, isHtml = true){
  if(!isHtml){
    return esc(raw).replace(/\n/g, '<br>')
  }
  const doc = new DOMParser().parseFromString(cleanMath(String(raw ?? '')), 'text/html')
  const walk = node => {
    if(node.nodeType === Node.TEXT_NODE) return esc(node.textContent)
    if(node.nodeType !== Node.ELEMENT_NODE) return ''
    const tag = node.tagName.toUpperCase()
    const inner = [...node.childNodes].map(walk).join('')
    if(!ALLOWED_TAGS.has(tag)) return inner
    if(tag === 'BR') return '<br>'
    const dir = node.getAttribute('dir')
    const attr = (dir === 'rtl' || dir === 'ltr') ? ` dir="${dir}"` : ''
    const lower = tag.toLowerCase()
    return `<${lower}${attr}>${inner}</${lower}>`
  }
  return [...doc.body.childNodes].map(walk).join('')
}

export function allFlashcards(){
  const builtIn = Array.isArray(catalog.flashcards?.cards) ? catalog.flashcards.cards : []
  const custom = (state.customCards || []).filter(c => !c.deleted).map(c => ({
    ...c, html: false, custom: true, deckId: 'custom_' + c.deck
  }))
  return [...builtIn, ...custom]
}

function progressOf(cardId){
  return state.cards?.[cardId] || null
}

function cardStatus(cardId, now = Date.now()){
  const p = progressOf(cardId)
  if(!p || (p.reps === 0 && p.lapses === 0 && p.interval === 0)) return 'new'
  if(p.due <= now) return 'due'
  if(p.interval >= 7) return 'mastered'
  return 'learning'
}

export function flashcardStats(now = Date.now()){
  const cards = allFlashcards()
  let due = 0, fresh = 0, mastered = 0, learning = 0
  for(const c of cards){
    const p = progressOf(c.id)
    if(!p){ fresh++; continue }
    if(p.due <= now) due++
    if(p.interval >= 7) mastered++
    else learning++
  }
  return {total: cards.length, due, fresh, dueOrNew: due + fresh, mastered, learning}
}

function computeNext(entry, rating, now = Date.now()){
  const cur = entry || {due: 0, interval: 0, ease: 2.5, reps: 0, lapses: 0, updated: 0}
  let {interval, ease, reps, lapses} = cur
  let nextDue = now
  if(rating === 1){
    // Again
    reps = 0
    lapses = (lapses || 0) + 1
    interval = 0
    ease = Math.max(1.3, +(ease - 0.2).toFixed(2))
    nextDue = now + 10 * 60 * 1000
  }else if(rating === 2){
    // Hard
    interval = reps === 0 ? 0.5 : Math.max(1, +(interval * 1.2).toFixed(1))
    ease = Math.max(1.3, +(ease - 0.15).toFixed(2))
    reps = reps + 1
    nextDue = now + Math.round(interval * DAY)
  }else if(rating === 3){
    // Good
    if(reps === 0) interval = 1
    else if(reps === 1) interval = 6
    else interval = Math.max(1, Math.round(interval * ease))
    reps = reps + 1
    nextDue = now + Math.round(interval * DAY)
  }else{
    // Easy
    if(reps === 0) interval = 4
    else interval = Math.max(2, Math.round(interval * ease * 1.3))
    ease = Math.min(3.0, +(ease + 0.15).toFixed(2))
    reps = reps + 1
    nextDue = now + Math.round(interval * DAY)
  }
  return {due: nextDue, interval, ease, reps, lapses, updated: now}
}

function formatInterval(days, rating){
  if(rating === 1) return '۱۰ دقیقه'
  if(days < 1) return fa(Math.round(days * 24)) + ' ساعت'
  if(days === 1) return '۱ روز'
  if(days < 30) return fa(Math.round(days)) + ' روز'
  const months = +(days / 30).toFixed(1)
  return fa(months) + ' ماه'
}

function groupDecks(){
  const now = Date.now()
  const map = new Map()
  for(const card of allFlashcards()){
    const key = card.deck || 'عمومی'
    if(!map.has(key)){
      map.set(key, {title: key, subject: card.subject || 'عمومی', cards: [], due: 0, fresh: 0, mastered: 0, learning: 0, custom: !!card.custom})
    }
    const d = map.get(key)
    d.cards.push(card)
    if(!card.custom) d.custom = false
    const p = progressOf(card.id)
    if(!p) d.fresh++
    else{
      if(p.due <= now) d.due++
      if(p.interval >= 7) d.mastered++
      else d.learning++
    }
  }
  return [...map.values()]
}

function detachKeys(){
  if(keyHandler){
    window.removeEventListener('keydown', keyHandler)
    keyHandler = null
  }
}

function startStudy(host, title, cards, practiceAll = false){
  const now = Date.now()
  let queue = practiceAll
    ? [...cards]
    : cards.filter(c => {
        const p = progressOf(c.id)
        return !p || p.due <= now
      })
  if(!queue.length){
    queue = [...cards]
    practiceAll = true
  }
  // Due cards first, then new cards
  queue.sort((a, b) => {
    const pa = progressOf(a.id), pb = progressOf(b.id)
    if(pa && !pb) return -1
    if(!pa && pb) return 1
    return (pa?.due || 0) - (pb?.due || 0)
  })
  studySession = {
    title,
    practiceAll,
    queue,
    total: queue.length,
    done: 0,
    again: 0,
    good: 0,
    flipped: false
  }
  browseDeck = null
  renderFlashcards(host)
}

async function rateCurrent(host, rating){
  if(!studySession || !studySession.queue.length) return
  const card = studySession.queue.shift()
  if(!studySession.practiceAll || progressOf(card.id) || rating >= 1){
    state.cards = state.cards || {}
    state.cards[card.id] = computeNext(progressOf(card.id), rating)
    await save()
  }
  if(rating === 1){
    studySession.again++
    // Re-insert 2 cards later (or at end) so user sees it again in this session
    const pos = Math.min(2, studySession.queue.length)
    studySession.queue.splice(pos, 0, card)
  }else{
    studySession.done++
    if(rating >= 3) studySession.good++
  }
  studySession.flipped = false
  renderFlashcards(host)
}

function openAddCardModal(host, defaultDeck = '', defaultSubject = 'مبانی برنامه‌سازی'){
  const decks = groupDecks().map(d => d.title)
  const d = modal('ساخت فلش‌کارت جدید', `
    <div class="fc-form">
      <div class="row">
        <div class="field"><label>درس</label><select id="fcSub">${SUBJECT_LIST.map(s => option(s, s, s === defaultSubject)).join('')}</select></div>
        <div class="field"><label>نام دسته (Deck)</label><input id="fcDeck" list="fcDeckList" value="${esc(defaultDeck || 'نکات شخصی')}" placeholder="مثلاً: C++ — فصل ۳"><datalist id="fcDeckList">${decks.map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist></div>
      </div>
      <div class="field"><label>روی کارت (سؤال یا نکتهٔ کلیدی)</label><textarea id="fcFront" rows="3" placeholder="مثلاً: پیچیدگی زمانی جستجوی دودویی چقدر است؟"></textarea></div>
      <div class="field"><label>پشت کارت (پاسخ و توضیح)</label><textarea id="fcBack" rows="4" placeholder="O(log n) — به شرط مرتب بودن آرایه"></textarea></div>
      <div class="actions">
        <button class="btn" id="fcSave">${icon('check',16)} ذخیره کارت</button>
        <button class="btn light" id="fcSaveMore">${icon('plus',16)} ذخیره و کارت بعدی</button>
        <button class="btn light" data-close>انصراف</button>
      </div>
    </div>
  `)
  const submit = async keepOpen => {
    const front = $('#fcFront', d).value.trim()
    const back = $('#fcBack', d).value.trim()
    const deck = $('#fcDeck', d).value.trim() || 'نکات شخصی'
    const subject = $('#fcSub', d).value || 'عمومی'
    if(!front || !back) return toast('روی کارت و پشت کارت را کامل وارد کن.')
    state.customCards = state.customCards || []
    state.customCards.unshift({
      id: 'uc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      deck, subject, front, back, created: Date.now()
    })
    await save()
    toast('فلش‌کارت جدید ذخیره شد.')
    if(keepOpen){
      $('#fcFront', d).value = ''
      $('#fcBack', d).value = ''
      $('#fcFront', d).focus()
      renderFlashcards(host)
    }else{
      d.close()
      renderFlashcards(host)
    }
  }
  $('#fcSave', d).onclick = () => submit(false)
  $('#fcSaveMore', d).onclick = () => submit(true)
}

async function importTsvFile(host, file){
  const text = await file.text()
  let deckName = file.name.replace(/\.[^.]+$/, '')
  let subject = 'عمومی'
  const lines = text.split(/\r?\n/)
  const added = []
  for(const raw of lines){
    const trimmed = raw.trim()
    if(!trimmed) continue
    if(trimmed.startsWith('#')){
      if(trimmed.toLowerCase().startsWith('#deck:')){
        const parts = trimmed.slice(6).trim().split('::').map(s => s.trim()).filter(Boolean)
        if(parts[0]?.startsWith('کنکور')) parts.shift()
        if(parts.length) deckName = parts.join(' — ')
      }
      continue
    }
    const idx = raw.indexOf('\t')
    if(idx < 0) continue
    const front = raw.slice(0, idx).trim()
    const back = raw.slice(idx + 1).trim()
    if(!front || !back) continue
    // Strip simple HTML tags cleanly for imported plain cards, or keep text readable
    const plain = s => new DOMParser().parseFromString(s.replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent.trim()
    added.push({
      id: 'uc_' + Date.now().toString(36) + '_' + added.length + '_' + Math.random().toString(36).slice(2, 5),
      deck: deckName,
      subject,
      front: plain(front),
      back: plain(back),
      created: Date.now()
    })
  }
  if(!added.length) return toast('هیچ کارتی در این فایل TSV پیدا نشد.')
  // Infer subject from deck name
  const hay = deckName.toLowerCase()
  if(hay.includes('c++') || hay.includes('برنامه')) subject = 'مبانی برنامه‌سازی'
  else if(hay.includes('ساختمان') || hay.includes('الگوریتم')) subject = 'ساختمان داده و طراحی الگوریتم'
  else if(hay.includes('سیستم')) subject = 'سیستم‌عامل'
  else if(hay.includes('پایگاه')) subject = 'پایگاه داده'
  else if(hay.includes('شبکه')) subject = 'شبکه‌های کامپیوتری'
  else if(hay.includes('معماری')) subject = 'معماری کامپیوتر'
  else if(hay.includes('مدار')) subject = 'مدار منطقی'
  else if(hay.includes('گسسته')) subject = 'ریاضیات گسسته'
  else if(hay.includes('نظریه')) subject = 'نظریه زبان‌ها و ماشین‌ها'
  else if(hay.includes('هوش') || hay.includes('یادگیری ماشین')) subject = 'هوش مصنوعی'
  else if(hay.includes('نرم‌افزار') || hay.includes('نرم افزار')) subject = 'مهندسی نرم‌افزار'
  else if(hay.includes('مدیریت')) subject = 'اصول و مبانی مدیریت'
  else if(hay.includes('آمار') || hay.includes('احتمال')) subject = 'آمار و احتمال مهندسی'
  else if(hay.includes('ریاضی عمومی') || hay.includes('ریاضی ۲')) subject = 'ریاضی عمومی'
  else if(hay.includes('جبر')) subject = 'جبر خطی'
  else if(hay.includes('زبان') || hay.includes('504') || hay.includes('۵۰۴')) subject = 'زبان انگلیسی'
  for(const c of added) c.subject = subject
  state.customCards = [...added, ...(state.customCards || [])]
  await save()
  toast(`${fa(added.length)} فلش‌کارت به دستهٔ «${deckName}» اضافه شد.`)
  renderFlashcards(host)
}

function renderStudyView(host){
  const s = studySession
  if(!s.queue.length){
    detachKeys()
    const acc = s.done ? Math.round((s.good / (s.done + s.again)) * 100) : 100
    host.innerHTML = `<div class="fc-done card">
      <div class="fc-done-icon">${icon('trophy', 42)}</div>
      <h2>مرور «${esc(s.title)}» کامل شد!</h2>
      <p>عالی بود! تمام کارت‌های این جلسه را مرور کردی و زمان مرور بعدی هر کارت با الگوریتم مرور فاصله‌دار (SM-2) تنظیم شد.</p>
      <div class="fc-done-stats">
        <div><strong>${fa(s.done)}</strong><span>کارت مرور شده</span></div>
        <div><strong>${fa(acc)}٪</strong><span>تسلط جلسه</span></div>
        <div><strong>${fa(s.again)}</strong><span>نیازمند تکرار</span></div>
      </div>
      <div class="actions">
        <button class="btn" id="fcBackDecks">${icon('layers-3', 17)} بازگشت به دسته‌ها</button>
      </div>
    </div>`
    $('#fcBackDecks', host).onclick = () => { studySession = null; renderFlashcards(host) }
    return
  }

  const card = s.queue[0]
  const curProgress = progressOf(card.id)
  const pct = Math.min(100, Math.round((s.done / Math.max(1, s.total)) * 100))
  const previews = [1, 2, 3, 4].map(r => formatInterval(computeNext(curProgress, r).interval, r))

  host.innerHTML = `<div class="fc-study">
    <div class="fc-study-top">
      <button class="btn light" id="fcExit">${icon('arrow-right', 17)} خروج از مرور</button>
      <div class="fc-study-title">
        <strong>${esc(s.title)}</strong>
        <span>${esc(card.subject)} · ${fa(s.done + 1)} از ${fa(s.total)}${s.practiceAll ? ' (مرور آزاد)' : ''}</span>
      </div>
      <span class="badge">${fa(s.queue.length)} باقی‌مانده</span>
    </div>
    <div class="fc-progress"><span style="width:${pct}%"></span></div>

    <div class="fc-stage">
      <div class="fc-card ${s.flipped ? 'flipped' : ''}" id="fcCard" tabindex="0" role="button" aria-label="برگرداندن فلش‌کارت">
        <div class="fc-face fc-front">
          <div class="fc-face-head">
            <span class="fc-pill">${esc(card.subject)}</span>
            <span class="fc-hint">پرسش / نکته</span>
          </div>
          <div class="fc-body">${sanitizeCardHtml(card.front, card.html !== false)}</div>
          <div class="fc-tap-hint">${icon('rotate-ccw', 15)} برای دیدن پاسخ کلیک کن یا کلید Space را بزن</div>
        </div>
        <div class="fc-face fc-back">
          <div class="fc-face-head">
            <span class="fc-pill ok">پاسخ</span>
            <span class="fc-hint">${esc(card.deck)}</span>
          </div>
          <div class="fc-body fc-answer">${sanitizeCardHtml(card.back, card.html !== false)}</div>
        </div>
      </div>
    </div>

    ${s.flipped ? `
      <div class="fc-rate-bar">
        <button class="fc-rate r1" data-rate="1"><b>دوباره</b><span>${esc(previews[0])}</span><kbd>۱</kbd></button>
        <button class="fc-rate r2" data-rate="2"><b>سخت</b><span>${esc(previews[1])}</span><kbd>۲</kbd></button>
        <button class="fc-rate r3" data-rate="3"><b>خوب</b><span>${esc(previews[2])}</span><kbd>۳</kbd></button>
        <button class="fc-rate r4" data-rate="4"><b>آسان</b><span>${esc(previews[3])}</span><kbd>۴</kbd></button>
      </div>
    ` : `
      <div class="fc-reveal-bar">
        <button class="btn fc-reveal-btn" id="fcReveal">${icon('eye', 18)} نمایش پاسخ <kbd>Space</kbd></button>
      </div>
    `}
  </div>`

  $('#fcExit', host).onclick = () => { detachKeys(); studySession = null; renderFlashcards(host) }
  const flip = () => {
    if(!studySession) return
    studySession.flipped = !studySession.flipped
    renderStudyView(host)
  }
  $('#fcCard', host).onclick = flip
  $('#fcReveal', host)?.addEventListener('click', flip)
  $$('[data-rate]', host).forEach(btn => btn.onclick = () => rateCurrent(host, +btn.dataset.rate))

  detachKeys()
  keyHandler = e => {
    if(document.querySelector('dialog[open]') || ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)) return
    if(e.code === 'Space' || e.key === 'Enter'){
      if(!studySession?.flipped){ e.preventDefault(); flip() }
    }else if(studySession?.flipped && ['1','2','3','4'].includes(e.key)){
      e.preventDefault()
      rateCurrent(host, +e.key)
    }else if(e.key === 'Escape'){
      detachKeys(); studySession = null; renderFlashcards(host)
    }
  }
  window.addEventListener('keydown', keyHandler)
}

function renderBrowseDeck(host, deck){
  detachKeys()
  const q = norm(searchQuery)
  const filtered = deck.cards.filter(c => !q || norm(c.front + ' ' + c.back).includes(q))
  host.innerHTML = `<div class="fc-browse">
    <div class="section">
      <div class="fc-crumb">
        <button class="btn light" id="fcBack">${icon('arrow-right', 16)} همهٔ دسته‌ها</button>
        <div><h2>${esc(deck.title)}</h2><p class="muted">${esc(deck.subject)} · ${fa(deck.cards.length)} کارت</p></div>
      </div>
      <div class="actions">
        <button class="btn" id="fcStartDeck">${icon('play', 16)} شروع مرور (${fa(deck.due + deck.fresh || deck.cards.length)})</button>
        <button class="btn light" id="fcAddInDeck">${icon('plus', 16)} کارت جدید</button>
      </div>
    </div>
    <div class="search fc-search">${icon('search', 18)}<input id="fcSearch" value="${esc(searchQuery)}" placeholder="جستجو در متن کارت‌های این دسته..."></div>
    <div class="fc-list">
      ${filtered.map((c, idx) => {
        const st = cardStatus(c.id)
        const labels = {new:'جدید', due:'نیاز به مرور', learning:'در حال یادگیری', mastered:'مسلط'}
        return `<article class="card fc-list-item">
          <div class="fc-list-head">
            <span class="fc-num">#${fa(idx + 1)}</span>
            <span class="fc-status st-${st}">${labels[st]}</span>
            ${c.custom ? `<button class="iconbtn" data-del="${esc(c.id)}" title="حذف کارت شخصی">${icon('trash-2', 16)}</button>` : ''}
          </div>
          <div class="fc-list-q">${sanitizeCardHtml(c.front, c.html !== false)}</div>
          <div class="fc-list-a">${sanitizeCardHtml(c.back, c.html !== false)}</div>
        </article>`
      }).join('') || '<div class="empty">کارتی با این عبارت پیدا نشد.</div>'}
    </div>
  </div>`
  $('#fcBack', host).onclick = () => { browseDeck = null; searchQuery = ''; renderFlashcards(host) }
  $('#fcStartDeck', host).onclick = () => startStudy(host, deck.title, deck.cards)
  $('#fcAddInDeck', host).onclick = () => openAddCardModal(host, deck.title, deck.subject)
  $('#fcSearch', host).oninput = e => { searchQuery = e.target.value; renderBrowseDeck(host, deck) }
  $$('[data-del]', host).forEach(btn => btn.onclick = () => {
    confirmBox('حذف فلش‌کارت', 'این کارت شخصی حذف شود؟', 'حذف', async () => {
      const target = (state.customCards || []).find(x => x.id === btn.dataset.del)
      if(target) target.deleted = true
      await save()
      toast('کارت حذف شد.')
      const updated = groupDecks().find(d => d.title === deck.title)
      if(updated) renderBrowseDeck(host, updated)
      else { browseDeck = null; renderFlashcards(host) }
    }, true)
  })
}

export function renderFlashcards(host, subjectParam = ''){
  if(subjectParam){
    const decoded = decodeURIComponent(subjectParam)
    if(decoded && decoded !== activeSubject){
      activeSubject = decoded
      studySession = null
      browseDeck = null
    }
  }
  if(studySession){
    renderStudyView(host)
    return
  }
  detachKeys()
  const decks = groupDecks()
  if(browseDeck){
    const found = decks.find(d => d.title === browseDeck)
    if(found){ renderBrowseDeck(host, found); return }
    browseDeck = null
  }
  const stats = flashcardStats()
  const subjects = ['همه', ...new Set(decks.map(d => d.subject))]
  if(!subjects.includes(activeSubject)) activeSubject = 'همه'
  const visible = decks.filter(d => activeSubject === 'همه' || d.subject === activeSubject)
  const visibleCards = visible.flatMap(d => d.cards)
  const visibleReady = visible.reduce((sum, d) => sum + d.due + d.fresh, 0)

  host.innerHTML = `
    <section class="fc-hero">
      <div class="fc-hero-copy">
        <span class="eyebrow">${icon('layers-3', 14)} مرور فاصله‌دار هوشمند (SM-2)</span>
        <h1>${activeSubject === 'همه' ? 'فلش‌کارت‌های کنکور ۱۴۰۶' : `فلش‌کارت‌های ${esc(activeSubject)}`}</h1>
        <p>نکات طلایی هر ۱۶ درس کنکور ارشد با زمان‌بندی هوشمند؛ هر بار فقط کارت‌هایی که نزدیک به فراموشی هستند را مرور کن.</p>
        <div class="actions">
          <button class="btn" id="fcStudyAll" ${visibleCards.length ? '' : 'disabled'}>${icon('zap', 17)} ${visibleReady ? `شروع مرور ${activeSubject === 'همه' ? 'امروز' : activeSubject} (${fa(visibleReady)} کارت)` : 'مرور آزاد این کارت‌ها'}</button>
          <button class="btn light" id="fcNew">${icon('plus', 17)} ساخت کارت جدید</button>
          <button class="btn light" id="fcImport">${icon('file-up', 17)} ورود فایل TSV</button>
        </div>
      </div>
      <div class="fc-hero-stats">
        <div class="fc-stat accent"><strong>${fa(stats.dueOrNew)}</strong><span>آمادهٔ مرور</span></div>
        <div class="fc-stat ok"><strong>${fa(stats.mastered)}</strong><span>مسلط‌شده</span></div>
        <div class="fc-stat"><strong>${fa(stats.learning)}</strong><span>در حال تثبیت</span></div>
        <div class="fc-stat"><strong>${fa(stats.total)}</strong><span>کل کارت‌ها</span></div>
      </div>
    </section>

    ${subjects.length > 2 ? `<div class="chips fc-chips">${subjects.map(s => `<button class="chip ${activeSubject === s ? 'on' : ''}" data-sub="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}

    <div class="fc-deck-grid">
      ${visible.map(d => {
        const ready = d.due + d.fresh
        const mastery = Math.round((d.mastered / Math.max(1, d.cards.length)) * 100)
        return `<article class="card fc-deck">
          <div class="fc-deck-top">
            <span class="fc-pill">${esc(d.subject)}</span>
            <span class="fc-ready ${ready ? 'has' : ''}">${ready ? fa(ready) + ' آمادهٔ مرور' : 'همه مرور شده ✓'}</span>
          </div>
          <h3>${esc(d.title)}</h3>
          <div class="fc-deck-meta">
            <span>${fa(d.cards.length)} کارت</span>
            <span>${fa(d.fresh)} جدید</span>
            <span>${fa(d.mastered)} مسلط</span>
          </div>
          <div class="bar"><span style="width:${mastery}%"></span></div>
          <div class="fc-deck-actions">
            <button class="btn" data-study="${esc(d.title)}">${icon('play', 16)} ${ready ? 'شروع مرور' : 'مرور آزاد'}</button>
            <button class="btn light" data-browse="${esc(d.title)}">${icon('list', 16)} مشاهدهٔ کارت‌ها</button>
          </div>
        </article>`
      }).join('') || `<div class="empty">
        <h3>هنوز فلش‌کارتی اضافه نشده</h3>
        <p>می‌توانی کارت جدید بسازی یا فایل TSV خروجی Anki را همین‌جا وارد کنی.</p>
      </div>`}
    </div>
    <input id="fcTsvInput" type="file" accept=".tsv,.txt,text/tab-separated-values,text/plain" hidden>
  `

  $('#fcStudyAll', host).onclick = () => {
    if(!visibleCards.length) return
    const label = activeSubject === 'همه' ? 'مرور جامع امروز' : `مرور ${activeSubject}`
    startStudy(host, label, visibleCards, visibleReady === 0)
  }
  $('#fcNew', host).onclick = () => openAddCardModal(host)
  $('#fcImport', host).onclick = () => $('#fcTsvInput', host).click()
  $('#fcTsvInput', host).onchange = e => {
    const file = e.target.files?.[0]
    if(file) importTsvFile(host, file)
    e.target.value = ''
  }
  $$('[data-sub]', host).forEach(btn => btn.onclick = () => { activeSubject = btn.dataset.sub; renderFlashcards(host) })
  $$('[data-study]', host).forEach(btn => btn.onclick = () => {
    const deck = decks.find(d => d.title === btn.dataset.study)
    if(deck) startStudy(host, deck.title, deck.cards, (deck.due + deck.fresh) === 0)
  })
  $$('[data-browse]', host).forEach(btn => btn.onclick = () => {
    browseDeck = btn.dataset.browse
    searchQuery = ''
    renderFlashcards(host)
  })
}
