import {fa,esc,norm,download} from './ui.js'

const COLORS=[
  {name:'زرد',ink:'#c28b00',hi:'#ffe14d'},
  {name:'سبز',ink:'#1b8f5a',hi:'#7be8ae'},
  {name:'آبی',ink:'#1d6fd8',hi:'#8cc5ff'},
  {name:'صورتی',ink:'#cc3377',hi:'#ff9ec8'},
  {name:'قرمز',ink:'#d13438',hi:'#ff9494'},
  {name:'ذغالی',ink:'#1f2a30',hi:'#93a8b3'}
]

const THEMES=[
  {id:'light',label:'روشن',icon:'sun'},
  {id:'sepia',label:'گرم (مترو)',icon:'eye'},
  {id:'night',label:'شب',icon:'moon'}
]

const THEME_KEY='darsyar-reader-theme'
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e}

export async function openReader(root,book,state,{save,close,toast,icon}){
  const isMobile=()=>window.matchMedia('(max-width: 820px)').matches
  let theme='light'
  try{
    const savedTheme=localStorage.getItem(THEME_KEY)
    if(THEMES.some(t=>t.id===savedTheme))theme=savedTheme
  }catch{}

  let drawOpen=!isMobile()
  let immersive=false

  root.innerHTML=''
  const wrap=el('div',`kr theme-${theme}${drawOpen?' draw-open':''}`)

  const head=el('header','kr-head')
  const tools=el('div','kr-tools')
  const body=el('div','kr-body')
  const stage=el('div','kr-stage')
  stage.dir='ltr'
  const paper=el('div','kr-paper')
  const canvas=el('canvas','kr-canvas')
  const img=el('img','kr-img')
  const textLayer=el('div','kr-text')
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('class','kr-ink')
  const selBar=el('button','kr-sel','هایلایت')
  selBar.type='button'
  selBar.hidden=true
  paper.append(canvas,img,textLayer,svg,selBar)
  stage.append(paper)

  const zoomHud=el('div','kr-hud')
  zoomHud.hidden=true

  const floatPill=el('button','kr-float-pill')
  floatPill.type='button'
  floatPill.title='نمایش نوار ابزار'

  const backdrop=el('div','kr-backdrop')
  const side=el('aside','kr-side')
  body.append(stage,zoomHud,floatPill,backdrop,side)

  const foot=el('footer','kr-foot')
  wrap.append(head,tools,body,foot)
  root.append(wrap)

  const $=s=>wrap.querySelector(s)
  const $$=s=>[...wrap.querySelectorAll(s)]
  const btn=(name,title,cls='')=>`<button type="button" class="kr-btn ${cls}" title="${esc(title)}" aria-label="${esc(title)}">${icon(name,19)}</button>`

  const themeObj=()=>THEMES.find(t=>t.id===theme)||THEMES[0]

  head.innerHTML=`
    <div class="kr-g kr-head-start">
      ${btn('arrow-right','بازگشت','kr-back')}
      <div class="kr-title-box">
        <span class="kr-title" title="${esc(book.title)}">${esc(book.title)}</span>
        <span class="kr-subpage"></span>
      </div>
    </div>
    <div class="kr-g kr-head-end">
      <button type="button" class="kr-btn kr-theme" title="تغییر تم مطالعه (${themeObj().label})" aria-label="تغییر تم مطالعه">${icon(themeObj().icon,19)}</button>
      ${btn('bookmark','نشانک صفحه','kr-bm')}
      ${btn('highlighter','ابزار حاشیه‌نویسی و قلم','kr-draw-toggle')}
      ${btn('notebook-pen','یادداشت، جستجو و صفحات','kr-side-toggle')}
      ${btn('maximize','تمام‌صفحه','kr-full kr-desk-only')}
    </div>`

  tools.innerHTML=`
    <div class="kr-tool-scroll">
      <div class="kr-g">
        ${btn('hand','جستجو و جابه‌جایی صفحه','kr-tool on')}
        ${btn('highlighter','ماژیک هایلایت','kr-tool')}
        ${btn('pen-tool','قلم حاشیه‌نویسی','kr-tool')}
        ${btn('eraser','پاک‌کن خط‌ها','kr-tool')}
      </div>
      <span class="kr-sep"></span>
      <div class="kr-g kr-colors">${COLORS.map((c,i)=>`<button type="button" class="kr-dot${i?'':' on'}" data-c="${i}" style="--c:${c.hi};--i:${c.ink}" title="${c.name}" aria-label="رنگ ${c.name}"></button>`).join('')}</div>
      <span class="kr-sep"></span>
      <div class="kr-g">
        ${btn('undo-2','واگرد','kr-undo')}
        ${btn('redo-2','بازانجام','kr-redo')}
        ${btn('trash-2','پاک کردن خط‌های این صفحه','kr-clear')}
      </div>
    </div>`

  const toolNames=['hand','marker','pen','eraser']
  $$('.kr-tool').forEach((b,i)=>b.dataset.t=toolNames[i])
  $('.kr-draw-toggle').classList.toggle('on',drawOpen)

  side.innerHTML=`
    <div class="kr-side-head">
      <div class="kr-tabs">
        <button type="button" class="on" data-tab="note">${icon('notebook-pen',16)}<span>یادداشت</span></button>
        <button type="button" data-tab="pages">${icon('list',16)}<span>صفحات</span></button>
        <button type="button" data-tab="search">${icon('search',16)}<span>جستجو</span></button>
      </div>
      <button type="button" class="kr-btn kr-side-close" title="بستن پنل" aria-label="بستن پنل">${icon('x',18)}</button>
    </div>
    <div class="kr-pane on" data-pane="note">
      <div class="kr-note-head"><b class="kr-note-title"></b><button type="button" class="kr-link kr-export">خروجی همهٔ یادداشت‌ها</button></div>
      <textarea class="kr-textarea" placeholder="نکات کلیدی، فرمول‌ها یا خلاصهٔ این صفحه را اینجا بنویس…"></textarea>
      <div class="kr-bm-list"></div>
    </div>
    <div class="kr-pane" data-pane="pages">
      <div class="kr-grid"></div>
    </div>
    <div class="kr-pane" data-pane="search">
      <div class="kr-search-row">
        <input type="search" class="kr-search-in" placeholder="جستجو در متن PDF…">
        <button type="button" class="kr-search-go">${icon('search',17)}</button>
      </div>
      <div class="kr-results"></div>
    </div>`

  foot.innerHTML=`
    <div class="kr-foot-row">
      <button type="button" class="kr-nav-btn kr-prev" title="صفحه قبل" aria-label="صفحه قبل">${icon('chevron-right',20)}</button>
      <div class="kr-pager-mid">
        <input type="range" class="kr-range" min="1" value="1" aria-label="نوار صفحه">
        <div class="kr-page-meta">
          <button type="button" class="kr-page-jump" title="پرش به صفحه">
            <span class="kr-cur-lbl">۱</span>
            <span class="kr-tot-lbl">/ ۱</span>
          </button>
          <div class="kr-zoom-group">
            <button type="button" class="kr-zbtn kr-zout" title="کوچک‌نمایی" aria-label="کوچک‌نمایی">${icon('zoom-out',16)}</button>
            <button type="button" class="kr-zpill" title="تغییر سریع زوم (۱۰۰٪ / ۱۵۰٪ / ۲۰۰٪)">۱۰۰٪</button>
            <button type="button" class="kr-zbtn kr-zin" title="بزرگ‌نمایی" aria-label="بزرگ‌نمایی">${icon('zoom-in',16)}</button>
          </div>
        </div>
      </div>
      <button type="button" class="kr-nav-btn kr-next" title="صفحه بعد" aria-label="صفحه بعد">${icon('chevron-left',20)}</button>
    </div>`

  let pdf=null,total=1,pageNum=Math.max(1,state.page||1),zoom=1
  let tool='hand',color=0,baseW=800,baseH=1100,vp=null
  let renderTask=null,renderSeq=0,destroyed=false,searchStop=0
  let hudTimer=null
  const redoStack={},textCache={}
  let blobUrl=null

  function showHud(msg){
    zoomHud.textContent=msg
    zoomHud.hidden=false
    clearTimeout(hudTimer)
    hudTimer=setTimeout(()=>{zoomHud.hidden=true},950)
  }

  function setImmersive(on){
    immersive=on
    wrap.classList.toggle('kr-immersive',on)
    if(on){
      wrap.classList.remove('side-open')
      selBar.hidden=true
    }
  }

  function setDrawOpen(on){
    drawOpen=on
    wrap.classList.toggle('draw-open',on)
    $('.kr-draw-toggle').classList.toggle('on',on)
    if(!on&&tool!=='hand')setTool('hand')
  }

  function cycleTheme(){
    const idx=(THEMES.findIndex(t=>t.id===theme)+1)%THEMES.length
    const prev=theme
    theme=THEMES[idx].id
    wrap.classList.remove(`theme-${prev}`)
    wrap.classList.add(`theme-${theme}`)
    const btnEl=$('.kr-theme')
    btnEl.innerHTML=icon(THEMES[idx].icon,19)
    btnEl.title=`تغییر تم مطالعه (${THEMES[idx].label})`
    try{localStorage.setItem(THEME_KEY,theme)}catch{}
    showHud(`حالت ${THEMES[idx].label}`)
  }

  function setTool(t){
    tool=t
    $$('.kr-tool').forEach(b=>b.classList.toggle('on',b.dataset.t===t))
    wrap.dataset.tool=t
    if(t!=='hand'){
      selBar.hidden=true
      if(immersive)setImmersive(false)
    }
  }

  if(book.format==='pdf'){
    const pdfjs=await import('./vendor/pdf.mjs')
    pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href
    const data=new Uint8Array(await book.blob.arrayBuffer())
    pdf=await pdfjs.getDocument({
      data,
      isEvalSupported:false,
      wasmUrl:new URL('vendor/wasm/',location.href).href,
      standardFontDataUrl:new URL('vendor/standard_fonts/',location.href).href
    }).promise
    total=pdf.numPages
    img.hidden=true
  }else{
    blobUrl=URL.createObjectURL(book.blob)
    img.src=blobUrl
    await new Promise((res,rej)=>{img.onload=res;img.onerror=rej})
    canvas.hidden=true
    textLayer.hidden=true
    total=1
  }

  if(destroyed){pdf?.destroy();if(blobUrl)URL.revokeObjectURL(blobUrl);return()=>{}}
  state.total=total
  pageNum=clamp(pageNum,1,total)

  const range=$('.kr-range')
  range.max=total
  $('.kr-tot-lbl').textContent='/ '+fa(total)
  if(total<=1){
    $('.kr-prev').disabled=true
    $('.kr-next').disabled=true
    range.hidden=true
  }

  function buildGrid(){
    const grid=$('.kr-grid')
    const frag=document.createDocumentFragment()
    for(let i=1;i<=total;i++){
      const b=el('button','kr-pnum',fa(i))
      b.type='button'
      b.dataset.p=i
      b.onclick=()=>{goPage(i);if(isMobile())wrap.classList.remove('side-open')}
      frag.append(b)
    }
    grid.innerHTML=''
    grid.append(frag)
    refreshMarksUI()
  }

  function refreshMarksUI(){
    const hasBm=state.bookmarks.includes(pageNum)
    $('.kr-bm').classList.toggle('on',hasBm)
    $$('.kr-pnum').forEach(b=>{
      const n=+b.dataset.p
      b.classList.toggle('cur',n===pageNum)
      b.classList.toggle('has-bm',state.bookmarks.includes(n))
      b.classList.toggle('has-note',!!(state.notes[n]?.trim()||state.marks[n]?.length))
    })
    const list=$('.kr-bm-list')
    const items=[...new Set([...state.bookmarks,...Object.keys(state.notes).filter(k=>state.notes[k]?.trim()).map(Number)])].sort((a,b)=>a-b)
    list.innerHTML=items.length
      ?'<div class="kr-bm-cap">صفحات نشان‌دار و یادداشت‌دار</div>'+items.map(n=>`<button type="button" class="kr-bm-item" data-p="${n}"><span>صفحهٔ ${fa(n)}</span><i>${state.bookmarks.includes(n)?'نشانک':''}${state.notes[n]?.trim()?' · یادداشت':''}</i></button>`).join('')
      :'<p class="kr-empty">هنوز نشانک یا یادداشتی برای این کتاب ثبت نکرده‌ای.</p>'
    $$('.kr-bm-item').forEach(b=>b.onclick=()=>{goPage(+b.dataset.p);if(isMobile())wrap.classList.remove('side-open')})
  }

  function updateChrome(){
    const curFa=fa(pageNum), totFa=fa(total)
    $('.kr-cur-lbl').textContent=curFa
    $('.kr-subpage').textContent=`صفحه ${curFa} از ${totFa}`
    floatPill.textContent=`${curFa} / ${totFa}`
    range.value=pageNum
    $('.kr-prev').disabled=pageNum<=1
    $('.kr-next').disabled=pageNum>=total
    $('.kr-zpill').textContent=fa(Math.round(zoom*100))+'٪'
    $('.kr-note-title').textContent='یادداشت صفحهٔ '+curFa
    $('.kr-textarea').value=state.notes[pageNum]||''
    $('.kr-undo').disabled=!(state.marks[pageNum]?.length)
    $('.kr-redo').disabled=!(redoStack[pageNum]?.length)
    $('.kr-clear').disabled=!(state.marks[pageNum]?.length)
    refreshMarksUI()
  }

  function drawInk(){
    const list=state.marks[pageNum]||[]
    svg.setAttribute('viewBox',`0 0 1000 ${Math.round(1000*baseH/baseW)}`)
    svg.innerHTML=list.map((s,idx)=>{
      const c=COLORS[s.color]||COLORS[0]
      const d=s.points.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ')
      return `<path data-i="${idx}" d="${d}" fill="none" stroke="${s.marker?c.hi:c.ink}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${s.marker?0.42:0.95}"/>`
    }).join('')
  }

  async function renderText(page,viewport){
    textLayer.innerHTML=''
    const content=await page.getTextContent()
    const items=content.items
    const frag=document.createDocumentFragment()
    for(const item of items){
      if(!item.str)continue
      const tx=item.transform
      const angle=Math.atan2(tx[1],tx[0])
      const size=Math.hypot(tx[2],tx[3])*viewport.scale
      if(size<2)continue
      const [x,y]=viewport.convertToViewportPoint(tx[4],tx[5])
      const s=document.createElement('span')
      s.textContent=item.str
      const w=item.width*viewport.scale
      s.style.cssText=`left:${x}px;top:${y-size}px;font-size:${size}px;height:${size*1.15}px;${w>0?`width:${w}px;`:''}${angle?`transform:rotate(${-angle}rad)`:''}`
      frag.append(s)
    }
    textLayer.append(frag)
  }

  async function renderPage(anchor){
    const seq=++renderSeq
    if(renderTask){try{renderTask.cancel()}catch{};renderTask=null}
    const pad=isMobile()?12:36
    const availW=Math.max(240,stage.clientWidth-pad)

    if(!pdf){
      baseW=img.naturalWidth||800
      baseH=img.naturalHeight||1100
      const w=Math.round(availW*zoom)
      const h=Math.round(w*baseH/baseW)
      paper.style.width=w+'px'
      paper.style.height=h+'px'
      img.style.width=w+'px'
      img.style.height=h+'px'
      drawInk()
      updateChrome()
      applyAnchor(anchor,w,h)
      return
    }

    const page=await pdf.getPage(pageNum)
    if(seq!==renderSeq||destroyed)return
    const raw=page.getViewport({scale:1})
    baseW=raw.width
    baseH=raw.height
    const fitScale=availW/baseW
    const scale=fitScale*zoom
    vp=page.getViewport({scale})
    const w=Math.round(vp.width), h=Math.round(vp.height)
    paper.style.width=w+'px'
    paper.style.height=h+'px'

    // Cap canvas backing store to prevent mobile Safari/Chrome GPU OOM at high zoom (up to 350%)
    const maxDim=isMobile()?3600:5200
    const rawDpr=Math.min(window.devicePixelRatio||1,2.5)
    const dpr=Math.max(1,Math.min(rawDpr,maxDim/Math.max(w,h,1)))

    // Render onto an offscreen canvas first so zooming never flashes a white screen
    const buf=document.createElement('canvas')
    buf.width=Math.max(1,Math.round(w*dpr))
    buf.height=Math.max(1,Math.round(h*dpr))
    const bctx=buf.getContext('2d',{alpha:false})
    bctx.fillStyle='#ffffff'
    bctx.fillRect(0,0,buf.width,buf.height)
    bctx.setTransform(dpr,0,0,dpr,0,0)

    renderTask=page.render({canvasContext:bctx,viewport:vp})
    try{await renderTask.promise}catch(e){if(e?.name==='RenderingCancelledException')return;throw e}
    if(seq!==renderSeq||destroyed)return

    canvas.width=buf.width
    canvas.height=buf.height
    canvas.style.width=w+'px'
    canvas.style.height=h+'px'
    const ctx=canvas.getContext('2d',{alpha:false})
    ctx.drawImage(buf,0,0)

    drawInk()
    updateChrome()
    applyAnchor(anchor,w,h)
    renderText(page,vp).catch(()=>{})
  }

  function applyAnchor(anchor,w,h){
    if(!anchor)return
    // Keep the exact normalized paper point (rx, ry) under viewport coordinate (vx, vy)
    const sr=stage.getBoundingClientRect()
    const pr=paper.getBoundingClientRect()
    const paperLeftInScroll=stage.scrollLeft+(pr.left-sr.left)
    const paperTopInScroll=stage.scrollTop+(pr.top-sr.top)
    stage.scrollLeft=Math.max(0,paperLeftInScroll+anchor.rx*w-anchor.vx)
    stage.scrollTop=Math.max(0,paperTopInScroll+anchor.ry*h-anchor.vy)
  }

  function goPage(n, dir=0){
    const target=clamp(Math.round(n),1,total)
    if(target===pageNum&&renderSeq>0)return
    pageNum=target
    state.page=pageNum
    state.time=Date.now()
    selBar.hidden=true
    stage.scrollTo({top:0,left:0})
    if(dir){
      paper.classList.remove('kr-flip-next','kr-flip-prev')
      void paper.offsetWidth
      paper.classList.add(dir>0?'kr-flip-next':'kr-flip-prev')
    }
    save()
    renderPage()
  }

  function setZoom(z, anchor=null, silent=false){
    const next=clamp(Math.round(z*100)/100,0.6,3.5)
    if(next===zoom&&!anchor)return
    zoom=next
    $('.kr-zpill').textContent=fa(Math.round(zoom*100))+'٪'
    if(!silent)showHud(fa(Math.round(zoom*100))+'٪')
    renderPage(anchor)
  }

  function cycleQuickZoom(){
    const next=zoom<1.3?1.5:zoom<1.85?2.0:1.0
    const sr=stage.getBoundingClientRect()
    const pr=paper.getBoundingClientRect()
    const anchor={
      rx:clamp((sr.left+sr.width/2-pr.left)/Math.max(1,pr.width),0,1),
      ry:clamp((sr.top+sr.height/2-pr.top)/Math.max(1,pr.height),0,1),
      vx:sr.width/2,
      vy:sr.height/2
    }
    setZoom(next,next===1?null:anchor)
  }

  function openPageJump(){
    const ans=window.prompt(`شماره صفحه را وارد کن (۱ تا ${total}):`,String(pageNum))
    if(ans===null)return
    const num=parseInt(ans.replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)),10)
    if(Number.isFinite(num))goPage(num)
  }

  // --- Ink coordinate conversion (exact 1000-unit viewBox compatibility with D1 schema) ---
  function toSvg(e){
    const r=paper.getBoundingClientRect()
    const scaleX=1000/Math.max(1,r.width)
    return [clamp((e.clientX-r.left)*scaleX,0,1000),clamp((e.clientY-r.top)*scaleX,0,1000*baseH/baseW)]
  }

  let drawing=null,panning=null,activePointers=new Set()

  paper.addEventListener('pointerdown',e=>{
    activePointers.add(e.pointerId)
    if(activePointers.size>1){
      // Multi-touch started -> cancel any active single-finger drawing or pan immediately
      if(drawing){drawing.el?.remove();drawing=null}
      panning=null
      return
    }
    if(e.target===selBar)return
    if(tool==='hand'){
      // Desktop mouse drag-to-pan when zoomed; touch uses native scroll + pinch/swipe handlers below
      if(e.pointerType==='mouse'&&e.button===0&&!e.target.closest('.kr-text span')){
        panning={id:e.pointerId,x:e.clientX,y:e.clientY,sl:stage.scrollLeft,st:stage.scrollTop}
      }
      return
    }
    e.preventDefault()
    paper.setPointerCapture(e.pointerId)
    const pt=toSvg(e)
    if(tool==='eraser'){
      eraseAt(pt)
      drawing={erase:true,id:e.pointerId}
      return
    }
    const marker=tool==='marker'
    const c=COLORS[color]
    const stroke={marker,color,width:marker?22:3.4,points:[pt]}
    const path=document.createElementNS('http://www.w3.org/2000/svg','path')
    path.setAttribute('fill','none')
    path.setAttribute('stroke',marker?c.hi:c.ink)
    path.setAttribute('stroke-width',stroke.width)
    path.setAttribute('stroke-linecap','round')
    path.setAttribute('stroke-linejoin','round')
    path.setAttribute('stroke-opacity',marker?'0.42':'0.95')
    path.setAttribute('d',`M${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`)
    svg.append(path)
    drawing={stroke,el:path,id:e.pointerId}
  })

  paper.addEventListener('pointermove',e=>{
    if(panning&&e.pointerId===panning.id){
      stage.scrollLeft=panning.sl-(e.clientX-panning.x)
      stage.scrollTop=panning.st-(e.clientY-panning.y)
      return
    }
    if(!drawing||e.pointerId!==drawing.id)return
    e.preventDefault()
    const pt=toSvg(e)
    if(drawing.erase){eraseAt(pt);return}
    const pts=drawing.stroke.points
    const last=pts[pts.length-1]
    if(Math.hypot(pt[0]-last[0],pt[1]-last[1])<1.8)return
    pts.push(pt)
    drawing.el.setAttribute('d',pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' '))
  })

  function endPointer(e){
    activePointers.delete(e.pointerId)
    if(panning&&e.pointerId===panning.id)panning=null
    if(!drawing||e.pointerId!==drawing.id)return
    if(drawing.erase){drawing=null;return}
    const s=drawing.stroke
    drawing=null
    if(s.points.length===1)s.points.push([s.points[0][0]+0.5,s.points[0][1]+0.5])
    ;(state.marks[pageNum]??=[]).push(s)
    redoStack[pageNum]=[]
    drawInk()
    updateChrome()
    save()
  }
  paper.addEventListener('pointerup',endPointer)
  paper.addEventListener('pointercancel',endPointer)

  function eraseAt(pt){
    const list=state.marks[pageNum]
    if(!list?.length)return
    const kept=list.filter(s=>!s.points.some(p=>Math.hypot(p[0]-pt[0],p[1]-pt[1])<Math.max(14,s.width)))
    if(kept.length!==list.length){
      state.marks[pageNum]=kept
      drawInk()
      updateChrome()
      save()
    }
  }

  // --- Native-grade Touch Gestures: 2-Finger Pinch-to-Zoom, Double-Tap Zoom, Single-Tap Immersive, One-Hand Swipe ---
  let pinch=null, touchTap=null, lastTapTime=0, lastTapX=0, lastTapY=0, singleTapTimer=null

  function touchDist(t1,t2){return Math.hypot(t1.clientX-t2.clientX,t1.clientY-t2.clientY)}

  stage.addEventListener('touchstart',e=>{
    if(e.touches.length===2&&tool==='hand'){
      e.preventDefault()
      clearTimeout(singleTapTimer)
      touchTap=null
      const t1=e.touches[0], t2=e.touches[1]
      const mx=(t1.clientX+t2.clientX)/2, my=(t1.clientY+t2.clientY)/2
      const sr=stage.getBoundingClientRect()
      const pr=paper.getBoundingClientRect()
      const rx=clamp((mx-pr.left)/Math.max(1,pr.width),0,1)
      const ry=clamp((my-pr.top)/Math.max(1,pr.height),0,1)
      pinch={
        d0:Math.max(12,touchDist(t1,t2)),
        z0:zoom,
        rx,ry,
        vx:mx-sr.left,
        vy:my-sr.top,
        next:zoom
      }
      paper.style.transformOrigin=`${(rx*100).toFixed(2)}% ${(ry*100).toFixed(2)}%`
      paper.classList.add('kr-pinching')
      return
    }
    if(e.touches.length===1&&tool==='hand'){
      const t=e.touches[0]
      touchTap={
        x0:t.clientX,y0:t.clientY,
        x1:t.clientX,y1:t.clientY,
        t0:Date.now(),
        moved:false,
        onBtn:!!e.target.closest('button,a,input,textarea')
      }
    }
  },{passive:false})

  stage.addEventListener('touchmove',e=>{
    if(pinch&&e.touches.length===2){
      e.preventDefault()
      const d=touchDist(e.touches[0],e.touches[1])
      const next=clamp(pinch.z0*(d/pinch.d0),0.6,3.5)
      pinch.next=next
      const ratio=next/pinch.z0
      paper.style.transform=`scale(${ratio.toFixed(4)})`
      showHud(fa(Math.round(next*100))+'٪')
      return
    }
    if(touchTap&&e.touches.length===1){
      const t=e.touches[0]
      touchTap.x1=t.clientX
      touchTap.y1=t.clientY
      if(Math.hypot(t.clientX-touchTap.x0,t.clientY-touchTap.y0)>10)touchTap.moved=true
    }
  },{passive:false})

  function finishPinch(){
    if(!pinch)return
    const p=pinch
    pinch=null
    paper.classList.remove('kr-pinching')
    paper.style.transform=''
    paper.style.transformOrigin=''
    setZoom(p.next,{rx:p.rx,ry:p.ry,vx:p.vx,vy:p.vy},true)
  }

  stage.addEventListener('touchend',e=>{
    if(pinch&&e.touches.length<2){
      finishPinch()
      return
    }
    if(!touchTap||e.touches.length>0)return
    const tap=touchTap
    touchTap=null
    if(tap.onBtn)return

    const dt=Date.now()-tap.t0
    const dx=tap.x1-tap.x0
    const dy=tap.y1-tap.y0

    // Horizontal swipe to turn pages when fit-width (zoom <= 1.08)
    if(total>1&&zoom<=1.08&&dt<460&&Math.abs(dx)>64&&Math.abs(dx)>Math.abs(dy)*1.55){
      // Persian RTL natural page turn: swipe right -> next page, swipe left -> previous page
      if(dx>0&&pageNum<total)goPage(pageNum+1,1)
      else if(dx<0&&pageNum>1)goPage(pageNum-1,-1)
      return
    }

    // Tap (no drag) & no active text selection
    if(!tap.moved&&dt<320&&!window.getSelection()?.toString().trim()){
      const now=Date.now()
      const isDouble=(now-lastTapTime)<300&&Math.hypot(tap.x0-lastTapX,tap.y0-lastTapY)<34
      if(isDouble){
        clearTimeout(singleTapTimer)
        lastTapTime=0
        const sr=stage.getBoundingClientRect()
        const pr=paper.getBoundingClientRect()
        const targetZoom=zoom>1.25?1.0:1.75
        const anchor=targetZoom===1?null:{
          rx:clamp((tap.x0-pr.left)/Math.max(1,pr.width),0,1),
          ry:clamp((tap.y0-pr.top)/Math.max(1,pr.height),0,1),
          vx:tap.x0-sr.left,
          vy:tap.y0-sr.top
        }
        setZoom(targetZoom,anchor)
      }else{
        lastTapTime=now
        lastTapX=tap.x0
        lastTapY=tap.y0
        clearTimeout(singleTapTimer)
        singleTapTimer=setTimeout(()=>{
          if(!destroyed&&!window.getSelection()?.toString().trim()){
            setImmersive(!immersive)
          }
        },285)
      }
    }
  },{passive:true})

  stage.addEventListener('touchcancel',()=>{
    if(pinch)finishPinch()
    touchTap=null
  },{passive:true})

  // --- Text Selection -> Instant Highlight ---
  function checkSelection(){
    if(tool!=='hand'){selBar.hidden=true;return}
    const sel=window.getSelection()
    if(!sel||sel.isCollapsed||!textLayer.contains(sel.anchorNode)){selBar.hidden=true;return}
    const rect=sel.getRangeAt(0).getBoundingClientRect()
    const pr=paper.getBoundingClientRect()
    if(!rect.width){selBar.hidden=true;return}
    selBar.style.left=clamp(rect.left-pr.left+rect.width/2,44,pr.width-44)+'px'
    selBar.style.top=Math.max(6,rect.top-pr.top-38)+'px'
    selBar.hidden=false
  }
  document.addEventListener('selectionchange',checkSelection)

  selBar.onclick=()=>{
    const sel=window.getSelection()
    if(!sel||sel.isCollapsed)return
    const rects=[...sel.getRangeAt(0).getClientRects()].filter(r=>r.width>2&&r.height>2)
    const pr=paper.getBoundingClientRect()
    const sx=1000/Math.max(1,pr.width)
    for(const r of rects){
      const y=(r.top+r.height/2-pr.top)*sx
      const x1=(r.left-pr.left)*sx, x2=(r.right-pr.left)*sx
      ;(state.marks[pageNum]??=[]).push({marker:true,color,width:Math.max(12,r.height*sx*0.95),points:[[x1,y],[x2,y]]})
    }
    sel.removeAllRanges()
    selBar.hidden=true
    redoStack[pageNum]=[]
    drawInk()
    updateChrome()
    save()
    toast('هایلایت ذخیره شد')
  }

  // --- Toolbar & Navigation Events ---
  $('.kr-back').onclick=close
  $('.kr-theme').onclick=cycleTheme
  $('.kr-draw-toggle').onclick=()=>setDrawOpen(!drawOpen)
  $('.kr-side-toggle').onclick=()=>{
    if(immersive)setImmersive(false)
    wrap.classList.toggle('side-open')
  }
  $('.kr-side-close').onclick=()=>wrap.classList.remove('side-open')
  backdrop.onclick=()=>wrap.classList.remove('side-open')
  floatPill.onclick=()=>setImmersive(false)

  $('.kr-bm').onclick=()=>{
    const i=state.bookmarks.indexOf(pageNum)
    if(i>=0)state.bookmarks.splice(i,1);else state.bookmarks.push(pageNum)
    state.bookmarks.sort((a,b)=>a-b)
    updateChrome()
    save()
    toast(i>=0?'نشانک برداشته شد':'صفحه نشانک‌گذاری شد')
  }

  $('.kr-full').onclick=()=>{
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
    else wrap.requestFullscreen?.().catch(()=>{})
  }

  $$('.kr-tool').forEach(b=>b.onclick=()=>setTool(b.dataset.t))
  $$('.kr-dot').forEach(b=>b.onclick=()=>{
    color=+b.dataset.c
    $$('.kr-dot').forEach(d=>d.classList.toggle('on',d===b))
    if(tool==='hand'||tool==='eraser')setTool('marker')
  })

  $('.kr-undo').onclick=()=>{
    const list=state.marks[pageNum]
    if(!list?.length)return
    ;(redoStack[pageNum]??=[]).push(list.pop())
    drawInk();updateChrome();save()
  }
  $('.kr-redo').onclick=()=>{
    const r=redoStack[pageNum]
    if(!r?.length)return
    ;(state.marks[pageNum]??=[]).push(r.pop())
    drawInk();updateChrome();save()
  }
  $('.kr-clear').onclick=()=>{
    if(!state.marks[pageNum]?.length)return
    if(!window.confirm('همهٔ خط‌کشی‌های این صفحه پاک شود؟'))return
    redoStack[pageNum]=[]
    delete state.marks[pageNum]
    drawInk();updateChrome();save()
  }

  $('.kr-prev').onclick=()=>goPage(pageNum-1,-1)
  $('.kr-next').onclick=()=>goPage(pageNum+1,1)
  range.oninput=()=>{$('.kr-cur-lbl').textContent=fa(+range.value)}
  range.onchange=()=>goPage(+range.value)
  $('.kr-page-jump').onclick=openPageJump
  $('.kr-zout').onclick=()=>setZoom(zoom-0.2)
  $('.kr-zin').onclick=()=>setZoom(zoom+0.2)
  $('.kr-zpill').onclick=cycleQuickZoom

  // --- Side Drawer Tabs, Notes & Search ---
  $$('.kr-tabs button').forEach(b=>b.onclick=()=>{
    const t=b.dataset.tab
    $$('.kr-tabs button').forEach(x=>x.classList.toggle('on',x===b))
    $$('.kr-pane').forEach(p=>p.classList.toggle('on',p.dataset.pane===t))
  })

  let noteTimer=null
  $('.kr-textarea').oninput=e=>{
    const val=e.target.value
    if(val.trim())state.notes[pageNum]=val;else delete state.notes[pageNum]
    clearTimeout(noteTimer)
    noteTimer=setTimeout(()=>{save();refreshMarksUI()},450)
  }

  $('.kr-export').onclick=()=>{
    const pages=Object.keys(state.notes).map(Number).sort((a,b)=>a-b)
    if(!pages.length){toast('یادداشتی برای خروجی گرفتن نیست');return}
    const out=[book.title,'='.repeat(40),...pages.map(p=>`\n--- صفحهٔ ${p} ---\n${state.notes[p]}`)].join('\n')
    download((book.title||'notes')+'.txt',out,'text/plain;charset=utf-8')
  }

  async function runSearch(){
    const q=norm($('.kr-search-in').value)
    const box=$('.kr-results')
    if(!pdf){box.innerHTML='<p class="kr-empty">جستجوی متن فقط برای فایل‌های PDF فعال است.</p>';return}
    if(!q){box.innerHTML='';return}
    const token=++searchStop
    box.innerHTML='<p class="kr-empty">در حال جستجو…</p>'
    let found=0
    box.innerHTML=''
    for(let i=1;i<=total;i++){
      if(token!==searchStop||destroyed)return
      if(!(i in textCache)){
        const pg=await pdf.getPage(i)
        const tc=await pg.getTextContent()
        textCache[i]=tc.items.map(x=>x.str).join(' ')
      }
      const txt=textCache[i], n=norm(txt), pos=n.indexOf(q)
      if(pos>=0){
        found++
        const snip=txt.slice(Math.max(0,pos-35),pos+75)
        const item=el('button','kr-hit',`<b>صفحهٔ ${fa(i)}</b><span>…${esc(snip)}…</span>`)
        item.type='button'
        item.onclick=()=>{goPage(i);if(isMobile())wrap.classList.remove('side-open')}
        box.append(item)
      }
    }
    if(!found&&token===searchStop)box.innerHTML='<p class="kr-empty">نتیجه‌ای پیدا نشد.</p>'
  }
  $('.kr-search-go').onclick=runSearch
  $('.kr-search-in').onkeydown=e=>{if(e.key==='Enter')runSearch()}

  // --- Desktop Keyboard & Resize ---
  const onKey=e=>{
    if(e.target.matches('input,textarea'))return
    if(e.key==='ArrowLeft')goPage(pageNum+1,1)
    else if(e.key==='ArrowRight')goPage(pageNum-1,-1)
    else if(e.key==='+'||e.key==='=')setZoom(zoom+0.2)
    else if(e.key==='-')setZoom(zoom-0.2)
    else if(e.key==='0')setZoom(1)
    else if(e.key==='Escape'){
      if(wrap.classList.contains('side-open'))wrap.classList.remove('side-open')
      else if(immersive)setImmersive(false)
      else close()
    }
  }
  window.addEventListener('keydown',onKey)

  let resizeTimer=null, lastW=stage.clientWidth
  const onResize=()=>{
    if(Math.abs(stage.clientWidth-lastW)<8)return
    lastW=stage.clientWidth
    clearTimeout(resizeTimer)
    resizeTimer=setTimeout(()=>renderPage(),180)
  }
  window.addEventListener('resize',onResize)

  setTool('hand')
  buildGrid()
  await renderPage()

  return ()=>{
    destroyed=true
    searchStop++
    clearTimeout(noteTimer)
    clearTimeout(resizeTimer)
    clearTimeout(hudTimer)
    clearTimeout(singleTapTimer)
    window.removeEventListener('keydown',onKey)
    window.removeEventListener('resize',onResize)
    document.removeEventListener('selectionchange',checkSelection)
    try{renderTask?.cancel()}catch{}
    pdf?.destroy()
    if(blobUrl)URL.revokeObjectURL(blobUrl)
  }
}
