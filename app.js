import {shelf,unlockShelf,lockShelf} from './shelf.js'
import {connect,connection,disconnect,sync,pages,queue,saveLibrary} from './sync.js'
let bundled=0
import {$,$$,icon,fa,esc,norm,ib,option,go,toast,modal,confirmBox,date,download,fieldName} from './ui.js'
import {init,state,save,catalog,books,getBlob,addFiles,transact,paperTitle,quality,setLite} from './data.js'
import {openReader} from './reader.js'
import {setup,runExam,history,report,expire,archiveList} from './exam.js'
const root=$('#main')
const tabs=[['library','book-open-text','درس‌خوان'],['exam','clipboard-list','شبیه‌ساز کنکور']]
let cleanup,routeId=0,previous='home',libQuery='',libSubject='',libFilter='',limit=20
const uniqueBooks=()=>books().sort((a,b)=>(state.reading[b.id]?.time||b.added||0)-(state.reading[a.id]?.time||a.added||0))
const topics=[
  [/برنامه/,'code-xml','C++','teal'],[/سیستم/,'cpu','OS','blue'],[/داده و طراحی/,'git-fork','DS','amber'],[/پایگاه/,'database','DB','purple'],
  [/شبکه/,'network','NET','rose'],[/زبان انگلیسی/,'languages','EN','blue'],[/گسسته/,'sigma','DM','purple'],
  [/هوش/,'brain-circuit','AI','teal'],[/آمار/,'chart-column-big','STAT','blue'],[/معماری/,'server','CA','amber'],
  [/منطقی/,'blocks','LD','rose'],[/نظریه/,'shapes','FL','blue'],[/جبر/,'variable','LA','teal']
]
function bookCard(b) {
  const [,symbol,abbr,color]=topics.find(([test])=>test.test(b.subject))||[null,'book-open-text','PDF','teal']
  const r=state.reading[b.id],favorite=state.favorites.includes(b.id)
  const total=r?.total||b.total,progress=total&&r?Math.round(100*r.page/total):0
  let title=b.title.replace(' - فرشید شیرافکن','')
  const folder=b.path?.split('/').at(-2)
  if(folder&&folder!==b.subject&&(/^[۰-۹]/.test(title)&&!title.includes(' - ')||['حل فصل‌ها','تمرین فصل‌ها','خام','تکمیل‌شده','جمع‌بندی','فصل‌ها'].includes(folder)))title=folder+' · '+title
  if(title.includes('مبانی و تحلیل پیچیدگی'))title='مبانی و تحلیل پیچیدگی'
  const author=b.title.includes('شیرافکن')?'فرشید شیرافکن':b.subject.replace(' و طراحی الگوریتم','')
  if(b.title.includes('زبان برنامه'))title='مبانی برنامه‌سازی <bdi>C++</bdi>'
  else title=esc(title)
  const fill=progress?`<span class="meter"><i style="width:${progress}%"></i></span>`:''
  return `<article class="bookcard ${color}">
   <a class="openbook" href="#read/${b.id}" title="${esc(b.path||b.title)}">
    <div class="art"><div class="minibook"><div class="ring"></div>${icon(symbol,44)}<b dir="ltr">${abbr}</b></div></div>
    <div class="bookbody"><h3>${title}</h3>
    <div class="meta"><span>${esc(author)}</span><i></i>${total?fa(total)+' صفحه':b.format.toUpperCase()}</div>
    ${r?`<div class="progress">${fill}<span>${fa(progress)}٪</span></div>`:''}</div>
   </a>
   ${ib('bookmark',favorite?'حذف از منتخب‌ها':'افزودن به منتخب‌ها',`data-fav="${b.id}" aria-pressed="${favorite}"`)}
   ${state.added[b.id]?ib('trash-2','پاک کردن فایل محلی',`data-remove="${b.id}"`):''}
  </article>`
}
function bookActions(container) {
  $$('[data-fav]',container).forEach(btn=>btn.onclick=()=>{
    const id=btn.dataset.fav,on=!state.favorites.includes(id)
    state.favorites=on?[...state.favorites,id]:state.favorites.filter(x=>x!==id)
    btn.setAttribute('aria-pressed',String(on))
    btn.title=on?'حذف از منتخب‌ها':'افزودن به منتخب‌ها'
    btn.setAttribute('aria-label',btn.title)
    save()
    if(libFilter==='favorites'&&$('#shelf'))paintShelf()
    toast(on?'به منتخب‌ها اضافه شد':'از منتخب‌ها حذف شد')
  })
  $$('[data-remove]',container).forEach(btn=>btn.onclick=()=>confirmBox('حذف نسخهٔ واردشده','فقط فایل واردشده از این مرورگر پاک می‌شود. یادداشت‌هایتان می‌ماند.','حذف',async()=>{
    await transact('files','delete',btn.dataset.remove)
    delete state.added[btn.dataset.remove]
    await save()
    render()
  },true))
}
const addButton=()=>`<button class="btn outline" id="upload">${icon('plus',18)}افزودن PDF</button>`
function upload() {
  const d=modal('افزودن به کتابخانه',`<p>فایل‌ها در همین مرورگر می‌مانند. با انتخاب پوشهٔ «منابع»، فایل‌های اصلی این دستگاه در اولویت قرار می‌گیرند.</p>
    <div class="uploadgrid">
    <label class="picker">${icon('file-up',28)}انتخاب فایل<input type="file" accept=".pdf,.jpg,.jpeg,.png" multiple></label>
    <label class="picker">${icon('folder-up',28)}انتخاب پوشه<input type="file" webkitdirectory multiple></label></div>
    <div class="hint" id="fileStatus">PDF، JPG و PNG</div>`)
  $$('input',d).forEach(input=>input.onchange=async()=>{
    const msg=$('#fileStatus')
    $$('input',d).forEach(el=>el.disabled=true)
    msg.textContent='در حال بررسی فایل‌ها…'
    try {
      const n=await addFiles(input.files,i=>msg.textContent=fa(i)+' فایل ذخیره شد')
      if(d.contains(msg))d.close()
      toast(n?fa(n)+' فایل به کتابخانه اضافه شد':'فایل قابل‌استفاده‌ای پیدا نشد')
      libSubject=libQuery=''
      libFilter=n?'added':''
      go('library')
    } catch {await save();toast('ذخیرهٔ فایل کامل نشد. فضای آزاد مرورگر را بررسی کنید.')}
  })
}
function libraryGate(){
  root.innerHTML=`<div class="empty">${icon('files',34)}
    <h2>دریافت دفترچه‌ها کامل نشد</h2>
    <p>برای آزمون نیازی به رمز نیست. اتصال به سایت را بررسی کن.</p>
    <button class="btn" id="retry">تلاش دوباره</button></div>`
  $('#retry').onclick=()=>location.reload()
}
const locked=()=>pages&&!catalog.books.length
function home(){
  const active=state.session
  const recent=uniqueBooks().find(b=>state.reading[b.id]?.time)
  const secure=locked()
  const latest=catalog.keys.slice().sort((a,b)=>b.year-a.year).slice(0,2)
  const years=latest.map(k=>`<a href="#exam/${k.field}/${k.year}">${esc(k.field==='ce'?'کامپیوتر':'فناوری اطلاعات')} ${fa(k.year)} ${icon('chevron-left',15)}</a>`).join('')
  root.innerHTML=`
    <div class="welcome"><div>${icon('graduation-cap',21)} کنکور ارشد کامپیوتر و فناوری اطلاعات</div>
    <h1>امروز از کجا شروع می‌کنی؟</h1></div>
    <div class="destinations">
      <section class="path study-path">
        <a class="path-main" href="#library">
          <div class="path-art"><img alt="" src="lesson.svg" width="340" height="210"><span>${icon(secure?'lock-keyhole':'book-open',16)}${secure?'ورود با رمز':'کتابخانهٔ من'}</span></div>
          <div class="path-copy">
            <h2>درس‌خوان</h2>
            <p>۳۳۹ کتاب و جزوه در ۱۳ درس. متن را هایلایت کن، یادداشت بگذار و از آخرین صفحه ادامه بده.</p>
            <b>${secure?'ورود به درس‌خوان':'رفتن به کتابخانه'} ${icon('chevron-left',18)}</b>
          </div>
        </a>
        <div class="path-foot">${recent?`<a class="resume" href="#read/${recent.id}">${icon('bookmark',16)}<span>ادامهٔ ${esc(recent.title)}</span>${icon('chevron-left',15)}</a>`:
          `<button id="upload">${icon('file-up',16)}PDF خودم</button><a href="#notes">${icon('notebook-pen',16)}یادداشت‌ها</a>`}</div>
      </section>
      <section class="path exam-path">
        <a class="path-main" href="#${active?'session':'exam'}">
          <div class="path-art"><img alt="" src="mock.svg" width="340" height="210"><span>${icon(active?'timer':'clipboard-list',16)}${active?'در حال برگزاری':'عمومی و رایگان'}</span></div>
          <div class="path-copy">
            <h2>شبیه‌ساز کنکور</h2>
            <p>${active?esc(active.title)+' · زمان هنوز در حال سپری شدن است. پاسخ‌های ثبت‌شده‌ات را ادامه بده.':'۳۹ آزمون با سؤال‌های واقعی کنکور. با زمان‌سنج و نمرهٔ منفی امتحان بده و کارنامه بگیر.'}</p>
            <b>${active?'ادامهٔ آزمون':'انتخاب آزمون'} ${icon('chevron-left',18)}</b>
          </div>
        </a>
        <div class="path-foot">${active||!years?'<a href="#archive">آرشیو آزمون‌ها</a><a href="#history">کارنامه‌ها</a>':years}</div>
      </section>
    </div>`
  if($('#upload'))$('#upload').onclick=upload
}
function subnav(route){
  const study=['library','notes'].includes(route)
  const links=study?[['library','library-big','کتابخانه'],['notes','notebook-pen','یادداشت‌ها']]:
    [['exam','clipboard-list','ساخت آزمون'],['archive','files','دفترچه‌ها'],['history','chart-no-axes-combined','کارنامه‌ها']]
  return `<nav class="subnav ${study?'study-sub':'exam-sub'}" aria-label="${study?'درس‌خوان':'شبیه‌ساز کنکور'}">
    ${links.map(([k,n,t])=>`<a href="#${k}" ${k===route||route==='report'&&k==='history'?'aria-current="page"':''}>${icon(n,17)}${t}</a>`).join('')}
    ${study&&shelf.unlocked?'<button id="lockShelf">'+icon('lock-keyhole',17)+'قفل کتابخانه</button>':''}
    </nav>`
}
function signIn(){
  root.innerHTML=`<section class="sign-in panel">
    <img alt="" src="lesson.svg" width="270" height="167">
    <h1>ورود به درس‌خوان</h1>
    <p>برای دسترسی به کتاب‌ها و جزوه‌ها رمز کتابخانه را وارد کن.</p>
    <form id="openShelf">
      <label for="libraryPassword">رمز کتابخانه</label>
      <input id="libraryPassword" type="password" dir="ltr" autocomplete="current-password" maxlength="160" required>
      <label class="remember"><input id="remember" type="checkbox">این دستگاه را به خاطر بسپار</label>
      <div role="alert" id="passError"></div>
      <button class="btn" type="submit">ورود به کتابخانه ${icon('chevron-left',18)}</button>
    </form>
    <button class="link" id="ownPDF">${icon('file-up',17)}مطالعهٔ PDF شخصی</button>
    ${books().length?'<button class="link" id="localOnly">فایل‌های این دستگاه</button>':''}
    </section>`
  const form=$('#openShelf'),input=$('#libraryPassword'),error=$('#passError')
  $('#ownPDF').onclick=upload
  if($('#localOnly'))$('#localOnly').onclick=()=>{libFilter='added';library()}
  form.onsubmit=async e=>{
    e.preventDefault()
    const submit=$('button[type=submit]',form)
    const previousLabel=submit.innerHTML
    submit.disabled=true
    submit.textContent='در حال باز کردن…'
    error.textContent=''
    try{
      catalog.books=await unlockShelf(input.value,$('#remember').checked)
      input.value=''
      libSubject=libQuery=libFilter=''
      if(root.contains(form))render()
    }catch(err){
      error.textContent=err.name==='TypeError'?'دریافت کتابخانه ممکن نشد. اتصال را بررسی کن.':err.message
      input.select()
    }finally{submit.innerHTML=previousLabel;submit.disabled=false}
  }
}
function paintShelf(){
  const all=uniqueBooks().filter(b=>(!libSubject||b.subject===libSubject)&&norm(b.path||b.title).includes(norm(libQuery))&&
    (!libFilter||(libFilter==='favorites'?state.favorites.includes(b.id):libFilter==='added'?state.added[b.id]:state.reading[b.id])))
  $('#count').textContent=fa(all.length)
  $('#shelf').innerHTML=all.slice(0,limit).map(bookCard).join('')||'<div class="empty">کتابی با این مشخصات پیدا نشد.</div>'
  $('#more').hidden=limit>=all.length
  bookActions($('#shelf'))
}
function library(){
  root.innerHTML=`<div class="section top"><h1>کتابخانه <small id="count"></small></h1>${addButton()}</div>
   <div class="toolbar">
    <label class="search">${icon('search')}<input id="query" type="search" value="${esc(libQuery)}" placeholder="جست‌وجو در کتاب‌ها و جزوه‌ها…" aria-label="جست‌وجوی کتاب"></label>
    <select id="subject" aria-label="درس"><option value="">همهٔ درس‌ها</option>${[...new Set(books().map(b=>b.subject))].map(s=>option(s,s,s===libSubject)).join('')}</select>
    <select id="filter" aria-label="وضعیت">${[['','همهٔ منابع'],['favorites','منتخب‌ها'],['reading','مطالعه‌شده'],['added','واردشده‌ها']].map(([k,v])=>option(k,v,k===libFilter)).join('')}</select>
   </div><div class="shelf" id="shelf"></div><button id="more" class="btn outline center">نمایش بیشتر</button>`
  $('#upload').onclick=upload
  if(locked()){
    $('.toolbar').insertAdjacentHTML('beforebegin','<button class="library-access" id="unlock">ورود با رمز کتابخانه</button>')
    $('#unlock').onclick=()=>{libFilter='';render()}
  }else if(shelf.unlocked&&!connection.active&&!bundled){
    $('.toolbar').insertAdjacentHTML('afterend','<label class="quality-choice"><input type="checkbox" id="originals">کیفیت اصلی از Cloudflare</label>')
    $('#originals').checked=shelf.originals
    $('#originals').onchange=e=>shelf.originals=e.target.checked
  }
  $('#more').onclick=()=>{limit+=24;paintShelf()}
  $('#query').oninput=e=>{libQuery=e.target.value;limit=20;paintShelf()}
  $('#subject').onchange=e=>{libSubject=e.target.value;limit=20;paintShelf()}
  $('#filter').onchange=e=>{libFilter=e.target.value;limit=20;paintShelf()}
  paintShelf()
}
function notes(){
  root.innerHTML=`<div class="section top"><h1>یادداشت‌ها و نشانک‌ها</h1></div>
    <div class="toolbar"><label class="search">${icon('search')}<input type="search" id="notefind" placeholder="جست‌وجو در یادداشت‌ها و منابع…" aria-label="جست‌وجوی یادداشت"></label>
    <select id="kind" aria-label="نوع"><option value="">همه</option><option value="notes">یادداشت‌ها</option><option value="marks">خط‌کشی‌ها</option><option value="bookmarks">نشانک‌ها</option></select></div>
    <div id="notelist" class="notelist"></div>`
  function draw(){
    const list=[]
    for(const [id,r] of Object.entries(state.reading).sort((a,b)=>b[1].time-a[1].time)){
      const nums=new Set([...Object.keys(r.notes),...Object.keys(r.marks),...r.bookmarks].map(Number))
      for(const page of [...nums].sort((a,b)=>a-b)){
        const types=[r.notes[page]&&'notes',r.marks[page]?.length&&'marks',r.bookmarks.includes(page)&&'bookmarks'].filter(Boolean)
        if(!types.length||($('#kind').value&&!types.includes($('#kind').value))||!norm(r.title+' '+(r.notes[page]||'')).includes(norm($('#notefind').value)))continue
        list.push(`<a class="panel note" href="#read/${esc(id)}/${page}"><div class="section"><h3>${esc(r.title)}</h3><span>صفحهٔ ${fa(page)}</span></div><p>${esc(r.notes[page])}</p><div class="tags">${types.map(t=>'<span>'+({notes:'یادداشت',marks:'خط‌کشی',bookmarks:'نشانک'})[t]+'</span>').join('')}</div></a>`)
      }
    }
    $('#notelist').innerHTML=list.join('')||`<div class="empty">${icon('notebook-pen',34)}هنوز موردی اینجا نیست. در کتاب‌خوان یادداشت یا نشانک اضافه کن.<a class="link" href="#library">رفتن به کتابخانه</a></div>`
  }
  $('#notefind').oninput=$('#kind').onchange=draw
  draw()
}
async function read(id,page,key=false){
  if(!key&&id.startsWith('key-')){id=id.slice(4);key=true}
  if(locked()&&!catalog.papers.some(p=>p.sha256===id)&&!state.added[id]){
    document.body.classList.remove('full')
    root.className='wrap content'
    signIn()
    root.insertAdjacentHTML('beforeend','<a class="link" href="#library">بازگشت به درس‌خوان</a>')
    return
  }
  const book=books().find(b=>b.id===id)||catalog.papers.filter(p=>p.sha256===id).map(p=>({title:fa(paperTitle(p)),id,format:'pdf'}))[0]
  if(!book)throw Error('فایل را دوباره از دستگاه وارد کنید.')
  const startRoute=routeId
  root.innerHTML='<div class="loading">در حال دریافت '+(connection.active&&!quality.lite?'نسخهٔ اصلی ':'')+'PDF…</div>'
  const blob=await getBlob(id,key)
  if(startRoute!==routeId)return
  const recordId=key?'key-'+id:id
  const r=state.reading[recordId]??={page:1,notes:{},marks:{},bookmarks:[]}
  if(+page>0)r.page=+page
  r.title=book.path?.replace(/\.pdf$/i,'').replaceAll('/',' · ')||book.title
  r.time=Date.now()
  if(key)r.title='کلید · '+book.title
  return openReader(root,{...book,title:r.title,blob},r,{save,close:()=>go(previous),toast,icon})
}
function statusLabel(){
  const badge=$('#syncStatus')
  if(badge){
    badge.textContent=connection.status
    badge.title=connection.last?'آخرین همگام‌سازی '+new Date(connection.last).toLocaleString('fa-IR'):'وضعیت اتصال'
  }
  const header=$('#access')
  if(header){
    header.classList.toggle('linked',connection.active)
    header.title=connection.active?connection.status:'همگام‌سازی شخصی'
    header.setAttribute('aria-label',header.title)
    header.innerHTML=icon('cloud-download',19)
  }
}
function accessPanel(){
  const d=modal('همگام‌سازی شخصی',`
    <div class="access-state"><b>وضعیت اتصال</b><span id="syncStatus" role="status"></span></div>
    ${connection.active?`
    <p>یادداشت‌ها، خط‌کشی‌ها، نشانک‌ها و پیشرفت منابع آرشیو، منتخب‌ها و کارنامه‌ها با حساب خصوصی شما همگام می‌شوند. فایل‌های شخصی و آزمون فعال روی دستگاه می‌مانند.</p>
    <label class="inline"><input id="lite" type="checkbox" ${quality.lite?'checked':''}> نسخهٔ سبک برای اینترنت کند</label>
    <p class="hint">در حالت عادی PDF اصلی باز می‌شود. در نسخهٔ سبک ممکن است رنگ و جست‌وجوی متن در دسترس نباشد.</p>
    <div class="actions"><button id="now" class="btn">${icon('refresh-cw',17)}همگام‌سازی</button><button id="disconnect" class="btn outline">قطع اتصال</button></div>`:`
    <p>برای همگام‌سازی در حساب مالک، فایل <bdi>darsyar-access.json</bdi> را روی دستگاه مورداعتماد انتخاب کن. مرورگر اتصال را به خاطر می‌سپارد.</p>
    <p class="hint">با اتصال، یادداشت و پیشرفت منابع آرشیو، منتخب‌ها و کارنامه‌ها با فضای خصوصی Cloudflare همگام می‌شوند. فایل‌های شخصی و آزمون فعال روی دستگاه می‌مانند.</p>
    <label class="picker btn">${icon('lock-keyhole')}انتخاب فایل اتصال<input type="file" id="accessFile" accept=".json"></label>`}
    <p class="hint" id="accessMessage" role="status"></p>
    <details class="offline-box" ${!connection.active&&!bundled?'open':''}><summary>استفاده از بستهٔ آفلاین</summary>
      <p class="hint">برای همهٔ PDFهای اصلی، فایل <bdi>darsyar-originals.zip</bdi> را انتخاب کن. به حدود ۲ گیگابایت فضای آزاد نیاز داری. از مخزن خصوصی هم می‌توانی بستهٔ سبک را بگیری. فایل‌ها در این مرورگر ذخیره می‌شوند.</p>
      <div class="actions"><a target="_blank" rel="noopener" class="btn light" href="https://github.com/Hoomanghkhani/konkoor406/archive/refs/heads/main.zip">دریافت بستهٔ سبک</a>
      <label class="btn outline picker">وارد کردن ZIP<input id="bundleFile" type="file" accept=".zip"></label></div>
      <p id="bundleMessage" class="hint" role="status"></p>
    </details>`)
  statusLabel()
  const msg=$('#accessMessage',d)
  if(connection.active){
    $('#lite').onchange=e=>setLite(e.target.checked)
    $('#now').onclick=async()=>{
      await sync()
      statusLabel()
    }
    $('#disconnect').onclick=()=>confirmBox('قطع اتصال','کلید از این مرورگر حذف می‌شود. یادداشت‌ها و کارنامه‌های ذخیره‌شده روی دستگاه و سرور می‌مانند.','قطع اتصال',async()=>{
      await disconnect()
      if(pages&&!bundled){
        await transact('records','delete','library')
        if(!shelf.unlocked)catalog.books=[]
      }
      render()
    })
  }else{
    $('#accessFile').onchange=async e=>{
      const file=e.target.files[0]
      if(!file)return
      e.target.disabled=true
      msg.textContent='در حال بررسی اتصال…'
      try{
        await connect(file)
        if(d.contains(msg))d.close()
        render()
        toast('اتصال به کتابخانه برقرار شد')
      }catch(error){
        if(!error.status&&!(error instanceof SyntaxError))$('.offline-box',d).open=true
        msg.textContent=error instanceof SyntaxError?'این فایل، فایل اتصال درس‌یار نیست.':error.status||error.message.includes('اتصال')?error.message:'ارتباط با سرور برقرار نشد. از بستهٔ آفلاین استفاده کن یا دوباره تلاش کن.'
      }finally{e.target.value='';e.target.disabled=false}
    }
  }
  $('#bundleFile').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    const hint=$('#bundleMessage',d)
    e.target.disabled=true
    hint.textContent='در حال بررسی فایل…'
    const keyInput=$('#accessFile',d)
    if(keyInput)keyInput.disabled=true
    try {
      const {importBundle,readBundleCatalog}=await import('./bundle.js')
      const index=await readBundleCatalog(file)
      if(!index&&!catalog.books.length)throw Error('این بسته فهرست کتابخانه ندارد.')
      const count=await importBundle(file,index||catalog,(name,blob)=>transact('files','put','bundle/'+name,blob),n=>{hint.textContent=fa(n)+' فایل وارد شد'})
      if(index)await saveLibrary(index)
      await transact('records','put','original-bundle',file.size>512*1024**2)
      await transact('records','put','bundle-count',count)
      bundled=count
      if(d.contains(hint))d.close()
      render()
      toast(fa(count)+' فایل برای مطالعه آماده شد')
    }catch(error){hint.textContent=error.name==='QuotaExceededError'?'فضای مرورگر کافی نیست.':error.message}
    finally{e.target.value='';e.target.disabled=false;if(keyInput)keyInput.disabled=false}
  }
}

function settings(){
  const d=modal('پشتیبان و داده‌ها',`
    <button class="link" id="accessSettings">${icon('database',18)}اتصال و همگام‌سازی</button>
    <p>پشتیبان شامل یادداشت‌ها، منتخب‌ها و کارنامه‌هاست. فایل‌های PDF، اطلاعات اتصال و آزمون در حال اجرا در پشتیبان نیستند.</p>
    <div class="actions"><button id="backup" class="btn">${icon('download')}دریافت پشتیبان</button>
    <label class="btn light picker">${icon('upload')}بازیابی<input type="file" id="restore" accept=".json"></label></div>
    <p><a class="link" target="_blank" rel="noopener" href="https://github.com/Hoomanghkhani/konkoor406/releases/tag/library-v1">${icon('external-link',17)}فایل‌های اصلی در مخزن خصوصی</a></p>`)
  $('#accessSettings').onclick=accessPanel
  $('#backup').onclick=()=>download('darsyar-backup.json',JSON.stringify({version:1,reading:state.reading,favorites:state.favorites,history:state.history}))
  $('#restore').onchange=async e=>{
    try {
      const obj=JSON.parse(await e.target.files[0].text())
      if(obj.version!==1||!obj.reading||!Array.isArray(obj.history)||!Array.isArray(obj.favorites))throw Error()
      for(const [id,r] of Object.entries(obj.reading)){
        if(!/^(?:key-)?[a-f0-9]{64}$/.test(id)||!Array.isArray(r.bookmarks)||!r.notes||!r.marks||!Number.isInteger(r.page))throw Error()
      }
      if(!obj.history.every(x=>typeof x.id==='string'&&Array.isArray(x.items)&&Array.isArray(x.groups)&&x.answers&&x.flags))throw Error()
      confirmBox('بازیابی پشتیبان','یادداشت‌ها، منتخب‌ها و کارنامه‌های فعلی با محتوای فایل جایگزین می‌شوند.','بازیابی',async()=>{
        for(const k of ['reading','favorites','history'])state[k]=obj[k]
        await save()
        d.close()
        render()
        toast('پشتیبان بازیابی شد')
      })
    } catch {toast('پشتیبان خوانده نشد. فایل را بررسی کنید.')}
  }
}
function archive(){
  root.innerHTML=`<div class="section top"><h1>آرشیو سؤالات</h1></div><div class="toolbar">
    <select aria-label="رشته" id="track"><option value="">هر دو رشته</option>${['ce','it'].map(f=>option(f,fieldName(f))).join('')}</select>
    <label class="search">${icon('search')}<input type="search" placeholder="جست‌وجوی سال…" id="yearfind" aria-label="سال"></label></div>
    <div id="archive"></div>`
  const draw=()=>{
    const filtered=catalog.keys.filter(k=>(!$('#track').value||$('#track').value===k.field)&&norm(k.year).includes(norm($('#yearfind').value))).sort((a,b)=>b.year-a.year)
    $('#archive').innerHTML=archiveList(filtered)
  }
  $('#track').onchange=$('#yearfind').oninput=draw
  draw()
}
async function render(){
  const current=++routeId
  $('#dialog').close()
  cleanup?.()
  cleanup=null
  window.scrollTo(0,0)
  const [route='home',a,b]=(location.hash.slice(1)||'home').split('/')
  if(!['read','session'].includes(route))previous=location.hash.slice(1)||'home'
  const full=['read','session'].includes(route)
  const tab=({archive:'exam',report:'exam',history:'exam',notes:'library'})[route]||route
  document.body.classList.toggle('full',full)
  $('#header').innerHTML=full?'':`<div class="wrap head">
   <a class="logo" href="#home"><img src="logo.svg" width="43" height="43" alt="">درس‌یار</a>
   <nav aria-label="بخش‌های اصلی">${tabs.map(([id,n,t])=>`<a href="#${id}" ${tab===id?'aria-current="page"':''}>${icon(n,19)}${t}</a>`).join('')}</nav>
   <div class="utilities"><span>${icon('calendar-days',18)}${date(Date.now(),true)}</span>${ib('lock-keyhole','اتصال به کتابخانه','id="access"')}${ib('settings','پشتیبان و تنظیمات','id="settings"')}</div>
  </div>${['exam','library'].includes(tab)?subnav(route):''}`
  if($('#lockShelf'))$('#lockShelf').onclick=async()=>{
    await lockShelf()
    if(!connection.active&&!bundled)catalog.books=[]
    libQuery=libFilter=libSubject=''
    go('library')
  }
  if(!full){$('#settings').onclick=settings;$('#access').onclick=accessPanel;statusLabel()}
  root.className=full?'':'wrap content'
  root.innerHTML='<div class="loading">در حال بارگذاری…</div>'
  try {
    expire()
    let done
    if(!catalog.keys.length&&(route==='archive'||(route==='exam'&&!state.session)))return libraryGate()
    switch(route){
      case 'library':if(locked()&&!(libFilter==='added'&&books().length))signIn();else library();break
      case 'notes':notes();break
      case 'archive':archive();break
      case 'exam':setup(root,a,b);break
      case 'session':done=await runExam(root);break
      case 'history':history(root);break
      case 'report':done=await report(root,a);break
      case 'read':done=await read(a,b);break
      default:home()
    }
    if(current===routeId)cleanup=done
    else done?.()
  }catch(error){
    if(current!==routeId)return
    root.innerHTML=`<div class="empty">${esc(error.message)}<button class="btn" id="connectMissing">اتصال به کتابخانه</button><a class="link" href="#home">بازگشت به خانه</a></div>`
    $('#connectMissing').onclick=accessPanel
  }
}
try {
  await init()
  bundled=await transact('records','get','bundle-count')||0
  window.addEventListener('connection-change',statusLabel)
  window.addEventListener('access-needed',accessPanel)
  window.addEventListener('study-updated',()=>{
    if(!$('#dialog').open&&['','#home','#notes','#library','#history'].includes(location.hash))render()
  })
  $('#dialog').addEventListener('close',()=>queue(400))
  window.addEventListener('hashchange',render)
  await render()
  setInterval(()=>{if(!document.body.classList.contains('full')&&expire())render()},1000)
} catch(error) {
  root.innerHTML='<div class="empty">کتابخانه باز نشد. اتصال و دسترسی مرورگر به ذخیره‌سازی را بررسی کن.<button class="btn" id="retry">تلاش مجدد</button></div>'
  $('#retry').onclick=()=>location.reload()
  console.error(error)
}
