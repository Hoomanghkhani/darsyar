const fa = n => Number(n).toLocaleString('fa-IR', { useGrouping: false })
const digits = s => String(s).replace(/[۰-۹٠-٩]/g, c => c.charCodeAt(0) & 15)
const normalize = s => digits(s).normalize('NFKC').toLowerCase().replace(/ك/g,'ک').replace(/[يى]/g,'ی')
  .replace(/[\u064b-\u065f\u200b-\u200f\u202a-\u202eـ\s]/g,'')
const clamp = (n, low, high) => Math.min(high, Math.max(low, n))
const colors = [
  ['زرد','#ffcf16'], ['سبز','#22be79'], ['آبی','#3285ff'],
  ['صورتی','#ec438f'], ['بنفش','#9456dd'], ['مشکی','#142641']
]
const textOf = content => content.items.map(i => i.str || '').join(' ')

// Use a stable 1000-unit page width for ink across zoom levels and devices.
function inkPath({ points, width, color, marker }) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'polyline')
  path.setAttribute('stroke', colors[color]?.[1] || colors[0][1])
  if (color === 5) path.classList.add('kr-dark-ink')
  path.setAttribute('stroke-width', String(clamp(+width, 1, 150)))
  path.setAttribute('stroke-opacity', marker ? '.43' : '1')
  path.setAttribute('stroke-linecap', marker && points.length > 1 ? 'butt' : 'round')
  path.setAttribute('points', points.join(' ') + (points.length === 1 ? ' ' + points[0] : ''))
  return path
}

function nearStroke([x, y], {points, width}) {
  const threshold = 11 + width / 2
  return points.some(([a,b], i) => {
    const [u,v] = points[i-1] || [a,b]
    const dx = a-u, dy = b-v
    const t = clamp(((x-u)*dx + (y-v)*dy) / (dx*dx + dy*dy || 1), 0, 1)
    return Math.hypot(x-u-t*dx, y-v-t*dy) <= threshold
  })
}

export async function openReader(root, book, state, { save, close, toast, icon }) {
  state.marks ||= {}
  state.notes ||= {}
  state.bookmarks ||= []
  const button = (action, symbol, label, caption = '') =>
    `<button type="button" data-do="${action}" title="${label}" aria-label="${label}">${icon(symbol,19)}${caption ? `<span>${caption}</span>` : ''}</button>`
  root.innerHTML = `<div class="kr" dir="rtl">
    <div class="kr-head">
      ${button('exit','x','بستن کتاب')}
      <strong class="kr-title"></strong>
      ${button('pages','list','فهرست صفحه‌ها','فهرست')}
      ${button('search','search','جست‌وجو در کتاب')}
      ${button('bookmark','bookmark','نشانک صفحه')}
      ${button('notes','notebook-pen','یادداشت‌ها و نشانک‌ها','یادداشت‌ها')}
      ${button('night','moon','حالت شب')}
    </div>
    <div class="kr-tools" role="toolbar" aria-label="ابزار مطالعه">
      <div>
        ${button('hand','hand','جابه‌جایی صفحه و انتخاب متن')}
        ${button('marker','highlighter','ماژیک','ماژیک')}
        ${button('pen','pen-tool','قلم','قلم')}
        ${button('eraser','eraser','پاک‌کن')}
        <i></i>
        <div class="kr-palette">${colors.map(([name,color], i)=>
          `<button type="button" data-do="color-${i}" title="${name}" aria-label="${name}" style="--ink:${color}"></button>`
        ).join('')}</div>
        <i></i>
        ${button('undo','undo-2','برگرداندن آخرین تغییر')}
        ${button('redo','redo-2','انجام دوباره')}
        ${button('clear','trash-2','پاک کردن همهٔ خطوط این صفحه')}
        <i></i>
        ${button('in','plus','بزرگ‌نمایی')}
        <button type="button" data-do="fit" title="اندازهٔ اصلی" aria-label="اندازهٔ اصلی"></button>
        ${button('out','minus','کوچک‌نمایی')}
        ${button('full','maximize','تمام‌صفحه')}
      </div>
    </div>
    <div class="kr-body">
      <aside class="kr-panel" hidden>
        <div class="kr-heading"><strong></strong>${button('dismiss','x','بستن پنل')}</div>
        <div class="kr-contents"></div>
      </aside>
      <div class="kr-view" tabindex="0" role="region" aria-label="صفحهٔ کتاب">
        <div class="kr-status" role="status">در حال باز کردن کتاب…</div>
        <div class="kr-paper" hidden>
          <div class="kr-source"></div>
          <svg class="kr-ink" xmlns="http://www.w3.org/2000/svg" aria-label="حاشیه‌نویسی"></svg>
        </div>
      </div>
    </div>
    <div class="kr-foot">
      ${button('prev','chevron-right','صفحهٔ قبل')}
      <form class="kr-jump"><label>صفحه <input aria-label="شمارهٔ صفحه" inputmode="numeric" autocomplete="off"></label> از <span>…</span></form>
      ${button('next','chevron-left','صفحهٔ بعد')}
      <input class="kr-range" aria-label="رفتن به صفحه" type="range" min="1" value="1">
      <span class="kr-percent"></span>
    </div>
  </div>`

  const reader = root.firstElementChild
  const $ = sel => reader.querySelector(sel)
  const control = key => $(`[data-do="${key}"]`)
  const view = $('.kr-view'), paper = $('.kr-paper'), source = $('.kr-source')
  const ink = $('.kr-ink'), status = $('.kr-status'), jump = $('.kr-jump input')
  const panel = $('.kr-panel'), contents = $('.kr-contents'), slider = $('.kr-range')
  $('.kr-title').textContent = book.title
  const abort = new AbortController()
  let pdf, pdfjs, task, renderTask, textLayer, imageUrl, original, currentPdfPage
  let loaded = false, disposed = false, generation = 0, searchId = 0
  let zoom = 100, pageWidth = 0, pageHeight = 0, panelName = ''
  let tool = 'hand', markerColor = 0, penColor = 5, drag = null
  let query = '', searchText = '', undo = [], redo = []
  const textCache = new Map()
  const marks = () => state.marks[state.page] || []
  const persist = () => { if (!disposed) save() }
  const setActive = (key, active) => control(key).setAttribute('aria-pressed', String(active))
  const on = (el, event, fn) => el.addEventListener(event, fn, {signal:abort.signal})
  function refreshTools() {
    for (const key of ['hand','marker','pen','eraser']) setActive(key, key === tool)
    for (const key of ['search','pages','notes']) setActive(key, key === panelName)
    colors.forEach((_, i) => setActive('color-'+i, i === (tool === 'pen' ? penColor : markerColor)))
    ink.classList.toggle('kr-writing', tool !== 'hand')
    ink.style.cursor = tool === 'eraser' ? 'cell' : 'crosshair'
    setActive('bookmark', state.bookmarks.includes(state.page))
    control('undo').disabled = !undo.length
    control('redo').disabled = !redo.length
    control('clear').disabled = !marks().length
    control('prev').disabled = state.page <= 1
    control('next').disabled = state.page >= state.total
    control('in').disabled = zoom >= 320
    control('out').disabled = zoom <= 60
    control('fit').textContent = fa(zoom)+'٪'
  }
  function refreshPage() {
    jump.value = fa(state.page)
    slider.max = state.total
    slider.value = state.page
    $('.kr-jump span').textContent = fa(state.total)
    $('.kr-percent').textContent = fa(Math.round(100 * state.page / state.total)) + '٪'
    refreshTools()
    if (panelName === 'notes') showNotes()
    if (panelName === 'pages') showPages()
    for (const b of contents.querySelectorAll('[data-page]'))
      b.classList.toggle('kr-current', Number(b.dataset.page) === state.page)
  }

  function layout() {
    if (!pageWidth) return
    const width = Math.min(view.clientWidth - (view.clientWidth < 620 ? 12 : 60), 870) * zoom / 100
    paper.style.width = width + 'px'
    paper.style.height = width * pageHeight / pageWidth + 'px'
    paper.style.setProperty('--kr-ratio', String(width / pageWidth))
    // Downsample explicitly so fine print survives fitting a large scan on mobile.
    const canvas = source.querySelector('canvas')
    if (canvas && original) {
      const pixels = Math.min(original.width, Math.ceil(width * devicePixelRatio))
      if (canvas.width === pixels) return
      canvas.width = pixels
      canvas.height = Math.ceil(pixels * pageHeight / pageWidth)
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(original, 0, 0, canvas.width, canvas.height)
    }
  }
  const resize = new ResizeObserver(layout)
  resize.observe(view)
  function changeZoom(next) {
    const center = (view.scrollTop + view.clientHeight / 2) / zoom
    zoom = clamp(next,60,320)
    layout()
    view.scrollTop = center * zoom - view.clientHeight / 2
    view.scrollLeft = (view.clientWidth - view.scrollWidth) / 2
    refreshTools()
  }

  function drawInk() {
    ink.replaceChildren(...marks().map(inkPath))
  }
  function applyInk(next) {
    if (next.length) state.marks[state.page] = next
    else delete state.marks[state.page]
    drawInk()
    refreshTools()
    if (panelName === 'notes') listNotes()
    persist()
  }
  function changeInk(next) {
    undo.push(marks())
    if (undo.length > 60) undo.shift()
    redo = []
    applyInk(next)
  }
  function point(e) {
    const rect = ink.getBoundingClientRect()
    return [e.clientX-rect.left,e.clientY-rect.top].map(v => Math.round(v*10000/rect.width)/10)
  }
  function startStroke(e) {
    if (tool === 'hand' || drag || e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    ink.setPointerCapture(e.pointerId)
    drag = { id:e.pointerId, strokes:marks() }
    if (tool === 'eraser') {
      moveStroke(e)
    } else {
      const marker = tool === 'marker'
      drag.line = { marker, width:marker ? 27 : 3.2, color:marker ? markerColor : penColor, points:[point(e)] }
      drag.path = inkPath(drag.line)
      ink.append(drag.path)
    }
  }
  function moveStroke(e) {
    if (drag?.id !== e.pointerId) return
    const p = point(e)
    if (!drag.line) {
      const filtered = drag.strokes.filter(line => !nearStroke(p, line))
      if (filtered.length !== drag.strokes.length) {
        drag.strokes = filtered
        ink.replaceChildren(...filtered.map(inkPath))
      }
      return
    }
    const points = drag.line.points
    if (e.shiftKey) p[1] = points[0][1]
    const last = points.at(-1)
    if (Math.hypot(p[0]-last[0],p[1]-last[1]) < 1) return
    points.push(p)
    drag.path.setAttribute('stroke-linecap','round')
    drag.path.setAttribute('points', points.join(' '))
  }
  function endStroke(e) {
    if (!drag || (e && drag.id !== e.pointerId)) return
    const next = drag.line ? [...drag.strokes,drag.line] : drag.strokes
    drag = null
    if (next !== marks() && (next.length || marks().length)) changeInk(next)
  }
  on(ink, 'pointerdown', startStroke)
  on(ink, 'pointermove', moveStroke)
  for (const type of ['pointerup','lostpointercapture','pointercancel']) on(ink,type,endStroke)

  // Keep native touch scrolling and allow selection on the PDF text layer.
  let pan
  on(paper, 'pointerdown', event => {
    if (tool !== 'hand' || event.button !== 0 || event.pointerType !== 'mouse') return
    if (event.target.closest('article,.kr-text-layer span')) return
    event.preventDefault()
    paper.setPointerCapture(event.pointerId)
    paper.classList.add('kr-panning')
    pan = { id:event.pointerId, x:view.scrollLeft+event.clientX, y:view.scrollTop+event.clientY }
  })
  on(paper, 'pointermove', event => {
    if (event.pointerId === pan?.id) view.scrollTo(pan.x-event.clientX,pan.y-event.clientY)
  })
  on(paper, 'lostpointercapture', event => {
    if (event.pointerId === pan?.id) {
      pan = null
      paper.classList.remove('kr-panning')
    }
  })

  // A text selection can be highlighted in a single action. Scans support freehand ink.
  function highlightSelection() {
    const sel = getSelection()
    if (!sel?.rangeCount || sel.isCollapsed || !source.contains(sel.anchorNode) || !source.contains(sel.focusNode)) return false
    const rect = ink.getBoundingClientRect()
    const scale = 1000 / rect.width
    const selected = []
    for (const box of sel.getRangeAt(0).getClientRects()) {
      if (!box.width || !box.height) continue
      const x = (box.left-rect.left)*scale, y = (box.top-rect.top+box.height/2)*scale
      selected.push({ marker:true, color:markerColor, width:box.height*scale, points:[[x,y],[x+box.width*scale,y]] })
    }
    sel.removeAllRanges()
    if (selected.length) changeInk([...marks(),...selected])
    return selected.length > 0
  }
  on(control('marker'),'mousedown', e => e.preventDefault())

  function markSearch(scroll = false) {
    // Persian words can be split across multiple positioned text runs in a PDF.
    const spans = [...source.querySelectorAll('.kr-text-layer span')]
    const words = spans.map(span => normalize(span.textContent))
    const text = words.join('')
    let hit = query ? text.indexOf(query) : -1, pos = 0
    spans.forEach((span,i) => {
      if (hit !== -1 && hit + query.length <= pos) hit = text.indexOf(query,pos)
      pos += words[i].length
      span.classList.toggle('kr-hit', hit !== -1 && hit < pos)
    })
    if (scroll) source.querySelector('.kr-hit')?.scrollIntoView({block:'center', inline:'center'})
  }
  async function renderPdf(no, id) {
    const page = await pdf.getPage(no)
    if (generation !== id) return
    currentPdfPage = page
    const base = page.getViewport({ scale:1 })
    pageWidth = base.width
    pageHeight = base.height
    const scale = Math.min(2300/pageWidth, 6500/pageHeight, Math.sqrt(9000000/(pageWidth*pageHeight)))
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    renderTask = page.render({ canvasContext:canvas.getContext('2d'), viewport })
    await renderTask.promise
    if (generation !== id) return
    original = canvas
    const visible = document.createElement('canvas')
    visible.width = 0
    source.append(visible)
    // Render only the passive text layer, never PDF actions, form links or scripts.
    page.getTextContent().then(async content => {
      if (generation !== id) return
      textCache.set(no,textOf(content))
      if (!content.items.length) return
      const wrapper = document.createElement('div')
      wrapper.className = 'kr-text-wrap'
      const layer = document.createElement('div')
      layer.className = 'kr-text-layer'
      layer.dir = 'ltr'
      wrapper.append(layer)
      source.append(wrapper)
      textLayer = new pdfjs.TextLayer({ textContentSource:content, container:layer, viewport:base })
      await textLayer.render()
      if (generation === id && query) markSearch(true)
    }).catch(() => { /* Scanned pages remain readable without a text layer. */ })
  }

  async function display(no) {
    if (disposed || !loaded) return
    endStroke()
    const id = ++generation
    renderTask?.cancel()
    textLayer?.cancel()
    currentPdfPage?.cleanup()
    undo = []
    redo = []
    pageWidth = 0
    original = null
    state.page = clamp(Math.round(Number(no)) || 1, 1, state.total)
    refreshPage()
    persist()
    status.textContent = 'در حال بارگذاری صفحه…'
    status.hidden = false
    paper.hidden = true
    source.replaceChildren()
    try {
      if (pdf) {
        await renderPdf(state.page,id)
      } else if (imageUrl) {
        const image = new Image()
        image.alt = book.title
        image.src = imageUrl
        await image.decode()
        pageWidth = image.naturalWidth
        pageHeight = image.naturalHeight
        source.append(image)
      } else {
        const item = book.pages[state.page-1]
        const article = document.createElement('article')
        const heading = document.createElement('h2'), body = document.createElement('p')
        heading.textContent = item.title
        body.textContent = item.text
        article.append(heading,body)
        source.append(article)
        await document.fonts.ready
        if (generation !== id) return
        paper.hidden = false
        pageWidth = article.offsetWidth
        pageHeight = article.offsetHeight
      }
      if (generation !== id) return
      ink.setAttribute('viewBox', '0 0 1000 '+(1000*pageHeight/pageWidth))
      drawInk()
      layout()
      status.hidden = true
      paper.hidden = false
      view.scrollTop = 0
      view.scrollLeft = 0
    } catch (error) {
      if (generation !== id) return
      status.textContent = 'نمایش این صفحه ممکن نیست. صفحهٔ دیگری را امتحان کن.'
      console.warn('Reader page',error)
    }
  }

  function pageLink(container, no, detail = '') {
    const link = document.createElement('button')
    link.type = 'button'
    link.dataset.page = no
    link.className = 'kr-link'
    link.classList.toggle('kr-current', no === state.page)
    const page = document.createElement('strong')
    page.textContent = 'صفحهٔ ' + fa(no)
    const text = document.createElement('span')
    text.textContent = detail
    link.append(page, text)
    container.append(link)
  }
  function showPages() {
    contents.innerHTML = '<div class="kr-grid"></div>'
    const grid = $('.kr-grid')
    for (let n = 1; n <= state.total; n++) {
      const item = document.createElement('button')
      item.type = 'button'
      item.dataset.page = n
      item.textContent = fa(n)
      if (state.bookmarks.includes(n)) item.classList.add('kr-tag')
      if (state.page === n) item.classList.add('kr-current')
      grid.append(item)
    }
    const selected = $('.kr-current')
    if (selected) contents.scrollTop = selected.offsetTop - contents.clientHeight / 2
  }
  function listNotes() {
    const list = $('.kr-list')
    list.replaceChildren()
    const pages = [...new Set([...Object.keys(state.notes).map(Number), ...state.bookmarks, ...Object.keys(state.marks).map(Number)])]
    if (!pages.length) list.textContent = 'هنوز یادداشت، نشانک یا خطی ثبت نکرده‌ای.'
    for (const n of pages.sort((a,b) => a-b)) {
      const info = [state.bookmarks.includes(n) ? 'نشانک' : '',
        state.marks[n]?.length ? fa(state.marks[n].length)+' خط' : '', state.notes[n]]
      pageLink(list, n, info.filter(Boolean).join(' · '))
    }
    control('export').disabled = !Object.keys(state.notes).length
    control('delete').disabled = !state.notes[state.page]
  }
  function showNotes() {
    contents.innerHTML = `<label class="kr-label" for="kr-note">یادداشت صفحهٔ ${fa(state.page)}</label>
      <textarea id="kr-note" placeholder="نکته‌ای بنویس…" rows="5"></textarea>
      <div class="kr-actions">
        ${button('done','check','ذخیرهٔ یادداشت','ذخیره')}
        ${button('delete','trash-2','حذف یادداشت این صفحه')}
        ${button('export','download','دانلود همهٔ یادداشت‌ها','دریافت')}
      </div>
      <strong class="kr-label">یادداشت‌ها و نشانک‌ها</strong><div class="kr-list"></div>`
    $('#kr-note').value = state.notes[state.page] || ''
    $('#kr-note').oninput = e => {
      const note = e.target.value
      if (note.trim()) state.notes[state.page] = note
      else delete state.notes[state.page]
      listNotes()
      persist()
    }
    listNotes()
  }
  function exportNotes() {
    const content = [book.title, ...Object.entries(state.notes).map(([n,note]) => 'صفحهٔ '+fa(n)+'\n'+note)]
    const a = document.createElement('a')
    a.download = book.title + ' - یادداشت‌ها.txt'
    a.href = URL.createObjectURL(new Blob(['\ufeff'+content.join('\n\n')], {type:'text/plain;charset=utf-8'}))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href),3000)
  }
  function showSearch() {
    contents.innerHTML = `<form class="kr-search"><input type="search" aria-label="عبارت جست‌وجو" required placeholder="جست‌وجو در متن و یادداشت‌ها">
      <button type="submit" aria-label="جست‌وجو">${icon('search',18)}</button></form>
      <p class="kr-hint" role="status">در صفحه‌های اسکن‌شده فقط یادداشت‌ها جست‌وجو می‌شوند.</p>
      <div class="kr-list"></div>`
    const input = $('.kr-search input')
    input.value = searchText
    input.focus()
    $('.kr-search').onsubmit = e => {
      e.preventDefault()
      searchText = input.value
      search()
    }
    if (searchText) search()
  }
  async function search() {
    const id = ++searchId
    const hint = $('.kr-hint'), list = $('.kr-list')
    list.replaceChildren()
    query = normalize(searchText)
    markSearch()
    if (!query) { hint.textContent = 'عبارت جست‌وجو را بنویس.'; return }
    let count = 0, readable = 0
    for (let n = 1; n <= state.total; n++) {
      hint.textContent = 'در حال جست‌وجو، صفحهٔ '+fa(n)+' از '+fa(state.total)
      if (!textCache.has(n) && pdf) {
        try {
          const page = await pdf.getPage(n)
          if (id !== searchId) return
          textCache.set(n, textOf(await page.getTextContent()))
        } catch { /* Continue with notes on an unreadable page. */ }
      }
      if (id !== searchId) return
      const item = book.pages?.[n-1]
      const text = textCache.get(n) || (item ? [item.title,item.text].join(' ') : '')
      if (text.trim()) readable++
      const note = state.notes[n] || ''
      const found = normalize(note).includes(query) ? note : text
      const pos = normalize(found).indexOf(query)
      if (pos >= 0) {
        count++
        let start = 0, posLeft = pos
        while (posLeft > 0 && start < found.length) posLeft -= normalize(found[start++]).length
        pageLink(list,n,(start > 30 ? '…' : '')+found.slice(Math.max(start-30,0),start+75))
      }
    }
    hint.textContent = (count ? fa(count)+' صفحه پیدا شد.' : 'نتیجه‌ای پیدا نشد.') +
      (readable < state.total ? ' صفحات تصویری متن قابل جست‌وجو ندارند.' : '')
  }
  const titles = {pages:'فهرست صفحه‌ها', notes:'دفتر مطالعه', search:'جست‌وجو'}
  function openPanel(name, keepHits = false) {
    ++searchId
    panelName = panelName === name ? '' : name
    panel.hidden = !panelName
    $('.kr-heading strong').textContent = titles[panelName] || ''
    if (panelName !== 'search' && query && !keepHits) { query = ''; markSearch() }
    if (panelName === 'pages') showPages()
    if (panelName === 'notes') { showNotes(); $('#kr-note').focus() }
    if (panelName === 'search') showSearch()
    refreshTools()
  }
  function bookmark() {
    const index = state.bookmarks.indexOf(state.page)
    if (index >= 0) state.bookmarks.splice(index,1)
    else state.bookmarks.push(state.page)
    refreshTools()
    if (panelName === 'notes') listNotes()
    if (panelName === 'pages') showPages()
    persist()
    toast(index >= 0 ? 'نشانک حذف شد' : 'صفحه به نشانک‌ها اضافه شد')
  }
  async function fullScreen() {
    try {
      if (document.fullscreenElement === reader) await document.exitFullscreen()
      else await reader.requestFullscreen()
    } catch { toast('نمایش تمام‌صفحه در این مرورگر در دسترس نیست.') }
  }

  const actions = {
    exit: () => { endStroke(); close() },
    dismiss: () => openPanel(''),
    search: () => openPanel('search'), pages: () => openPanel('pages'), notes: () => openPanel('notes'),
    prev: () => { if (state.page > 1) display(state.page-1) },
    next: () => { if (state.page < state.total) display(state.page+1) },
    in: () => changeZoom(zoom+20), out: () => changeZoom(zoom-20), fit: () => changeZoom(100),
    bookmark, full: fullScreen, export: exportNotes,
    done: () => { persist(); openPanel(''); toast('یادداشت به‌روز شد') },
    delete: () => {
      if (!confirm('یادداشت این صفحه حذف شود؟')) return
      delete state.notes[state.page]
      persist()
      showNotes()
    },
    night: () => {
      const night = reader.classList.toggle('kr-night')
      control('night').innerHTML = icon(night ? 'sun' : 'moon',19)
      setActive('night', night)
    },
    undo: () => { if (undo.length) { redo.push(marks()); applyInk(undo.pop()) } },
    redo: () => { if (redo.length) { undo.push(marks()); applyInk(redo.pop()) } },
    clear: () => { if (marks().length) changeInk([]) },
  }
  on(reader, 'click', event => {
    const b = event.target.closest('button')
    if (!b || b.disabled || disposed) return
    const action = b.dataset.do
    if (action === 'exit') { actions.exit(); return }
    if (!loaded) return
    if (b.dataset.page) {
      const no = +b.dataset.page
      if (matchMedia('(max-width: 760px)').matches) openPanel('', panelName === 'search')
      if (state.page !== no) display(no)
      else if (query) markSearch(true)
      else view.scrollTop = 0
    } else if (['hand','marker','pen','eraser'].includes(action)) {
      if (action === 'marker' && highlightSelection()) return
      tool = tool === action ? 'hand' : action
      refreshTools()
    } else if (action?.startsWith('color-')) {
      const idx = +action.slice(6)
      if (tool === 'pen') penColor = idx
      else { markerColor = idx; tool = 'marker' }
      refreshTools()
    } else actions[action]?.()
  })
  on(document, 'fullscreenchange', () => {
    control('full').innerHTML = icon(document.fullscreenElement === reader ? 'minimize' : 'maximize',19)
  })
  control('full').hidden = !document.fullscreenEnabled
  on($('.kr-jump'), 'submit', e => {
    e.preventDefault()
    if (!loaded) return
    const no = Number(digits(jump.value))
    if (Number.isInteger(no) && no >= 1 && no <= state.total) display(no)
    else { toast('شمارهٔ صفحه باید بین ۱ تا '+fa(state.total)+' باشد.'); jump.value = fa(state.page) }
    jump.blur()
  })
  on(jump, 'focus', () => jump.select())
  on(jump, 'blur', () => { if (loaded) jump.value = fa(state.page) })
  on(slider, 'input', () => { jump.value = fa(slider.value) })
  on(slider, 'change', () => display(+slider.value))
  on(document, 'keydown', e => {
    if (!loaded || disposed || !reader.isConnected || e.altKey || e.defaultPrevented) return
    if (e.key === 'Escape') {
      if (panelName || query) openPanel('')
      else { tool = 'hand'; refreshTools() }
      return
    }
    if (e.target.closest('input,textarea,[contenteditable]')) return
    const key = e.key.toLowerCase()
    const cmd = e.ctrlKey || e.metaKey
    const action = cmd ? ({f:'search',z:e.shiftKey?'redo':'undo',y:'redo'})[key]
      : ({arrowleft:'next',arrowright:'prev',pagedown:'next',pageup:'prev','+':'in','-':'out'})[key]
    if (action) { e.preventDefault(); actions[action]() }
  })

  function dispose() {
    if (disposed) return
    endStroke()
    disposed = true
    ++generation
    ++searchId
    abort.abort()
    resize.disconnect()
    if (document.fullscreenElement === reader) document.exitFullscreen().catch(() => {})
    renderTask?.cancel()
    textLayer?.cancel()
    task?.destroy().catch(() => {})
    if (imageUrl) URL.revokeObjectURL(imageUrl)
    original = null
    source.replaceChildren()
    textCache.clear()
  }
  try {
    if (book.format === 'pdf') {
      pdfjs = await import('./vendor/pdf.mjs')
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.mjs',import.meta.url).href
      task = pdfjs.getDocument({
        data: await book.blob.arrayBuffer(),
        isEvalSupported:false,
        wasmUrl:new URL('./vendor/wasm/',import.meta.url).href,
        standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href
      })
      pdf = await task.promise
      state.total = pdf.numPages
    } else if (book.format === 'text' && book.pages?.length) state.total = book.pages.length
    else {
      imageUrl = URL.createObjectURL(book.blob)
      state.total = 1
    }
    if (!reader.isConnected) { dispose(); return dispose }
    loaded = true
    await display(state.page || 1)
  } catch (error) {
    status.textContent = error.name === 'PasswordException' ?
      'برای مطالعه، نسخهٔ بدون رمز فایل را وارد کن.' : 'فایل قابل خواندن نیست. نسخهٔ سالم فایل را وارد کن.'
    console.warn('Reader',error)
  }
  return dispose
}
