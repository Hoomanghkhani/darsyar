import {shelf,unlockShelf,lockShelf} from './shelf.js'
import {connect,connection,disconnect,sync,pages,queue,saveLibrary,registerUser,loginUser,logoutUser,createLocalProfile,switchLocalProfile,deleteLocalProfile} from './sync.js'
import {$,$$,icon,fa,latin,esc,norm,ib,option,go,toast,modal,confirmBox,date,download,fieldName} from './ui.js'
import {init,state,save,catalog,books,getBlob,addFiles,transact,paperTitle,quality,setLite} from './data.js'
import {openReader} from './reader.js'
import {setup,runExam,history,report,expire,archiveList} from './exam.js'
import {renderFlashcards,flashcardStats} from './flashcards.js'

const root=$('#main')
const tabs=[
  ['home','house','خانه'],
  ['library','book-open-text','درس‌خوان'],
  ['exam','clipboard-list','شبیه‌ساز کنکور'],
  ['flashcards','layers-3','فلش‌کارت']
]
let bundled=0,cleanup,routeId=0,previous='home',libQuery='',libSubcat='',libTab='subjects',limit=36

// Natural Persian/English numeric sorting so فصل ۰۱ < فصل ۰۲ < فصل ۱۰
const naturalCompare=(a,b)=>latin(a).localeCompare(latin(b),'fa',{numeric:true,sensitivity:'base'})

const topics=[
  [/برنامه/,'code-xml','C++','teal'],[/سیستم/,'cpu','OS','blue'],[/داده و طراحی/,'git-fork','DS','amber'],[/پایگاه/,'database','DB','purple'],
  [/شبکه/,'network','NET','rose'],[/زبان انگلیسی/,'languages','EN','blue'],[/گسسته/,'sigma','DM','purple'],
  [/هوش/,'brain-circuit','AI','teal'],[/آمار/,'chart-column-big','STAT','blue'],[/معماری/,'server','CA','amber'],
  [/منطقی/,'blocks','LD','rose'],[/نظریه/,'shapes','FL','blue'],[/جبر/,'variable','LA','teal']
]
const topicOf=subject=>topics.find(([test])=>test.test(subject||''))||[null,'book-open-text','PDF','teal']

// Konkoor 1406 structured subject buckets
const SUBJECT_GROUPS=[
  {
    id:'shared',
    title:'دروس تخصصی مشترک (کامپیوتر و IT)',
    desc:'هستهٔ اصلی با بیشترین همپوشانی و ضریب در هر دو رشته',
    subjects:['مبانی برنامه‌سازی','ساختمان داده و طراحی الگوریتم','سیستم‌عامل','شبکه‌های کامپیوتری','پایگاه داده','هوش مصنوعی']
  },
  {
    id:'ce',
    title:'دروس تخصصی مهندسی کامپیوتر (۱۲۷۷)',
    desc:'سخت‌افزار، معماری و مبانی نظری علوم کامپیوتر',
    subjects:['مدار منطقی','معماری کامپیوتر','نظریه زبان‌ها و ماشین‌ها']
  },
  {
    id:'math',
    title:'ریاضیات پایه و مهندسی',
    desc:'ریاضیات گسسته، آمار و احتمال مهندسی و جبر خطی',
    subjects:['ریاضیات گسسته','آمار و احتمال مهندسی','جبر خطی']
  },
  {
    id:'lang',
    title:'زبان انگلیسی و منابع تکمیلی',
    desc:'زبان عمومی و تخصصی ارشد + فایل‌های شخصی',
    subjects:['زبان انگلیسی']
  }
]

const SUBCAT_ORDER=[
  'کتاب و مرجع اصلی',
  'جزوهٔ آموزشی',
  'آموزش وریلاگ',
  'اسلاید دانشگاه',
  'نکته و تست',
  'تمرین و سؤالات خام',
  'پاسخ و حل تمرین',
  'حل ارشد کامپیوتر',
  'حل ارشد IT',
  'جمع‌بندی',
  'سایر منابع'
]

function subcategoryOf(b){
  const parts=(b.path||'').split('/')
  if(parts.length<=2)return 'کتاب و مرجع اصلی'
  const folders=parts.slice(1,-1).join(' / ')
  if(folders.includes('جمع‌بندی'))return 'جمع‌بندی'
  if(folders.includes('وریلاگ'))return 'آموزش وریلاگ'
  if(folders.includes('اسلاید'))return 'اسلاید دانشگاه'
  if(folders.includes('حل ارشد کامپیوتر')||folders.endsWith('/کامپیوتر')||folders.includes('نکته و تست / کامپیوتر'))return 'حل ارشد کامپیوتر'
  if(folders.includes('حل ارشد فناوری اطلاعات')||folders.includes('فناوری اطلاعات'))return 'حل ارشد IT'
  if(folders.includes('تکمیل‌شده')||folders.includes('حل فصل'))return 'پاسخ و حل تمرین'
  if(folders.includes('خام')||folders.includes('تمرین فصل'))return 'تمرین و سؤالات خام'
  if(folders.includes('نکته و تست'))return 'نکته و تست'
  if(folders.includes('آموزش'))return 'جزوهٔ آموزشی'
  return 'سایر منابع'
}

const recentBooks=()=>books().sort((a,b)=>(state.reading[b.id]?.time||b.added||0)-(state.reading[a.id]?.time||a.added||0))

function cleanBookTitle(b){
  let title=b.title.replace(' - فرشید شیرافکن','')
  if(title.includes('مبانی و تحلیل پیچیدگی'))return 'مبانی و تحلیل پیچیدگی'
  if(title.includes('زبان برنامه'))return 'مبانی برنامه‌سازی C++'
  return title
}

function bookCard(b, showSubject=false) {
  const [,symbol,abbr,color]=topicOf(b.subject)
  const r=state.reading[b.id],favorite=state.favorites.includes(b.id)
  const total=r?.total||b.total,progress=total&&r?Math.min(100,Math.round(100*r.page/total)):0
  const subcat=subcategoryOf(b)
  const rawTitle=cleanBookTitle(b)
  const title=rawTitle.includes('C++')?esc(rawTitle).replace('C++','<bdi>C++</bdi>'):esc(rawTitle)
  const subLabel=showSubject?b.subject:subcat
  const fill=progress?`<span class="meter"><i style="width:${progress}%"></i></span>`:''
  return `<article class="bookcard ${color}">
   <a class="openbook" href="#read/${b.id}" title="${esc(b.path||b.title)}">
    <div class="art"><div class="minibook"><div class="ring"></div>${icon(symbol,40)}<b dir="ltr">${abbr}</b></div></div>
    <div class="bookbody">
      <span class="book-subcat">${esc(subLabel)}</span>
      <h3>${title}</h3>
      <div class="meta"><span>${total?fa(total)+' صفحه':b.format.toUpperCase()}</span>${r?`<i></i><span>صفحهٔ ${fa(r.page)}</span>`:''}</div>
      ${r?`<div class="progress">${fill}<span>${fa(progress)}٪</span></div>`:''}
    </div>
   </a>
   ${ib('bookmark',favorite?'حذف از منتخب‌ها':'افزودن به منتخب‌ها',`data-fav="${b.id}" aria-pressed="${favorite}"`)}
   ${state.added[b.id]?ib('trash-2','پاک کردن فایل محلی',`data-remove="${b.id}"`):''}
  </article>`
}

function bookActions(container, onFavChange) {
  $$('[data-fav]',container).forEach(btn=>btn.onclick=()=>{
    const id=btn.dataset.fav,on=!state.favorites.includes(id)
    state.favorites=on?[...state.favorites,id]:state.favorites.filter(x=>x!==id)
    btn.setAttribute('aria-pressed',String(on))
    btn.title=on?'حذف از منتخب‌ها':'افزودن به منتخب‌ها'
    btn.setAttribute('aria-label',btn.title)
    save()
    onFavChange?.()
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
      libQuery=''
      libTab=n?'added':'subjects'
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

function daysToKonkoor(){
  // 16 Ordibehesht 1406 = 2027-05-06
  const target=new Date('2027-05-06T08:00:00+03:30').getTime()
  return Math.max(0,Math.ceil((target-Date.now())/(24*60*60*1000)))
}

function home(){
  const active=state.session
  const recent=recentBooks().find(b=>state.reading[b.id]?.time)
  const secure=locked()
  const fc=flashcardStats()
  const readingCount=Object.keys(state.reading).length
  const examCount=state.history.length
  const userName=connection.user?.displayName||(connection.profile&&connection.profile.id!=='default'?connection.profile.name:'')
  const daysLeft=daysToKonkoor()

  root.innerHTML=`
    <section class="home-hero">
      <div class="home-hero-copy">
        <span class="eyebrow">${icon('graduation-cap',15)} کنکور ارشد کامپیوتر (۱۲۷۷) و IT (۱۲۷۶)</span>
        <h1>${userName?`سلام ${esc(userName)}، آمادهٔ مطالعه هستی؟`:'امروز از کجا شروع می‌کنی؟'}</h1>
        <p>همهٔ منابع دسته‌بندی‌شده، شبیه‌ساز تصادفی کنکور و فلش‌کارت‌های مرور فاصله‌دار در یک فضای یکپارچه.</p>
      </div>
      <div class="home-countdown">
        <strong>${fa(daysLeft)}</strong>
        <span>روز تا کنکور ۱۴۰۶</span>
      </div>
    </section>

    <div class="home-telemetry">
      <a class="tele-card" href="#flashcards">
        <div class="tele-ic teal">${icon('layers-3',20)}</div>
        <div><strong>${fa(fc.dueOrNew)}</strong><span>فلش‌کارت آمادهٔ مرور</span></div>
      </a>
      <a class="tele-card" href="#library">
        <div class="tele-ic blue">${icon('book-open-text',20)}</div>
        <div><strong>${fa(readingCount)}</strong><span>منبع در حال مطالعه</span></div>
      </a>
      <a class="tele-card" href="#history">
        <div class="tele-ic amber">${icon('chart-no-axes-combined',20)}</div>
        <div><strong>${fa(examCount)}</strong><span>آزمون ثبت‌شده</span></div>
      </a>
    </div>

    ${recent?`<div class="continue-bar panel">
      <div class="continue-info">
        <span class="eyebrow">${icon('bookmark-check',14)} ادامهٔ آخرین مطالعه</span>
        <h3>${esc(cleanBookTitle(recent))}</h3>
        <p>${esc(recent.subject)} · صفحهٔ ${fa(state.reading[recent.id].page)}${recent.total?' از '+fa(recent.total):''}</p>
      </div>
      <a class="btn" href="#read/${recent.id}">${icon('play',16)} ادامهٔ مطالعه</a>
    </div>`:''}

    <div class="destinations tri">
      <section class="path study-path">
        <a class="path-main" href="#library">
          <div class="path-art"><img alt="" src="lesson.svg" width="340" height="210"><span>${icon(secure?'lock-keyhole':'book-open',15)}${secure?'ورود با رمز':'۱۳ درس دسته‌بندی‌شده'}</span></div>
          <div class="path-copy">
            <h2>درس‌خوان</h2>
            <p>کتاب‌ها، جزوه‌های آموزشی و نکته و تست با دسته‌بندی تمیز درسی، هایلایت و یادداشت صفحه‌به‌صفحه.</p>
            <b>${secure?'ورود به درس‌خوان':'باز کردن کتابخانه'} ${icon('chevron-left',18)}</b>
          </div>
        </a>
        <div class="path-foot">
          <button id="upload">${icon('file-up',16)}PDF شخصی</button>
          <a href="#notes">${icon('notebook-pen',16)}یادداشت‌ها</a>
        </div>
      </section>

      <section class="path exam-path">
        <a class="path-main" href="#${active?'session':'exam'}">
          <div class="path-art"><img alt="" src="mock.svg" width="340" height="210"><span>${icon(active?'timer':'shuffle',15)}${active?'در حال برگزاری':'تصادفی و استاندارد'}</span></div>
          <div class="path-copy">
            <h2>شبیه‌ساز کنکور</h2>
            <p>${active?esc(active.title)+' · زمان هنوز در حال سپری شدن است.':'با یک کلیک یک کنکور واقعی و تصادفی (کامپیوتر یا IT) با زمان‌سنج، نمرهٔ منفی و کارنامهٔ تحلیلی بگیر.'}</p>
            <b>${active?'ادامهٔ آزمون':'شروع شبیه‌سازی'} ${icon('chevron-left',18)}</b>
          </div>
        </a>
        <div class="path-foot">
          <a href="#archive">آرشیو دفترچه‌ها</a>
          <a href="#history">کارنامه‌ها</a>
        </div>
      </section>

      <section class="path fc-path">
        <a class="path-main" href="#flashcards">
          <div class="path-art fc-art">
            <div class="fc-art-graphic">${icon('layers-3',56)}</div>
            <span>${icon('zap',15)}${fc.dueOrNew?fa(fc.dueOrNew)+' کارت برای امروز':'الگوریتم SM-2'}</span>
          </div>
          <div class="path-copy">
            <h2>فلش‌کارت هوشمند</h2>
            <p>نکات کلیدی جزوه‌ها و کتاب‌ها با سیستم مرور فاصله‌دار (Anki-style)، پشتیبانی از TSV و ساخت کارت شخصی.</p>
            <b>رفتن به فلش‌کارت‌ها ${icon('chevron-left',18)}</b>
          </div>
        </a>
        <div class="path-foot">
          <span>${fa(fc.total)} کارت فعال</span>
          <span>${fa(fc.mastered)} مسلط‌شده</span>
        </div>
      </section>
    </div>`
  if($('#upload'))$('#upload').onclick=upload
}

function subnav(route){
  const study=['library','notes'].includes(route)
  const links=study?[['library','library-big','درس‌ها و منابع'],['notes','notebook-pen','یادداشت‌ها و نشانک‌ها']]:
    [['exam','shuffle','شبیه‌ساز کنکور'],['archive','files','آرشیو دفترچه‌ها'],['history','chart-no-axes-combined','کارنامه‌ها']]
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
  if($('#localOnly'))$('#localOnly').onclick=()=>{libTab='added';library()}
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
      libQuery=libSubcat=''
      libTab='subjects'
      if(root.contains(form))render()
    }catch(err){
      error.textContent=err.name==='TypeError'?'دریافت کتابخانه ممکن نشد. اتصال را بررسی کن.':err.message
      input.select()
    }finally{submit.innerHTML=previousLabel;submit.disabled=false}
  }
}

function subjectStats(subject, allBooks){
  const list=allBooks.filter(b=>b.subject===subject)
  let readCount=0, subcats=new Map()
  for(const b of list){
    if(state.reading[b.id])readCount++
    const sc=subcategoryOf(b)
    subcats.set(sc,(subcats.get(sc)||0)+1)
  }
  const topTags=[...subcats.keys()].sort((a,b)=>SUBCAT_ORDER.indexOf(a)-SUBCAT_ORDER.indexOf(b)).slice(0,3)
  return {count:list.length,readCount,pct:list.length?Math.round(100*readCount/list.length):0,topTags}
}

function renderSubjectDetail(subjectName){
  const allBooks=books().filter(b=>b.subject===subjectName).sort((a,b)=>naturalCompare(a.path||a.title,b.path||b.title))
  if(!allBooks.length){go('library');return}
  const [,symbol,abbr,color]=topicOf(subjectName)
  const subcatCounts=new Map()
  for(const b of allBooks){
    const sc=subcategoryOf(b)
    subcatCounts.set(sc,(subcatCounts.get(sc)||0)+1)
  }
  const subcats=[...subcatCounts.keys()].sort((a,b)=>{
    const ia=SUBCAT_ORDER.indexOf(a), ib=SUBCAT_ORDER.indexOf(b)
    return (ia<0?99:ia)-(ib<0?99:ib)
  })
  if(libSubcat&&!subcatCounts.has(libSubcat))libSubcat=''
  const readCount=allBooks.filter(b=>state.reading[b.id]).length
  const pct=Math.round(100*readCount/allBooks.length)

  root.innerHTML=`
    <div class="sub-banner ${color}">
      <div class="sub-banner-top">
        <a class="btn light" href="#library">${icon('arrow-right',16)} همهٔ درس‌ها</a>
        <div class="actions">${addButton()}</div>
      </div>
      <div class="sub-banner-main">
        <div class="sub-badge ${color}">${icon(symbol,28)}<span dir="ltr">${abbr}</span></div>
        <div>
          <h1>${esc(subjectName)}</h1>
          <p>${fa(allBooks.length)} منبع آموزشی · ${fa(readCount)} مورد شروع شده (${fa(pct)}٪)</p>
        </div>
      </div>
      <div class="bar"><span style="width:${pct}%"></span></div>
    </div>

    <div class="sub-controls">
      <div class="chips" id="subcatChips">
        <button class="chip ${!libSubcat?'on':''}" data-sc="">همه (${fa(allBooks.length)})</button>
        ${subcats.map(sc=>`<button class="chip ${libSubcat===sc?'on':''}" data-sc="${esc(sc)}">${esc(sc)} (${fa(subcatCounts.get(sc))})</button>`).join('')}
      </div>
      <label class="search sub-search">${icon('search',18)}<input id="subQuery" type="search" value="${esc(libQuery)}" placeholder="جستجو داخل ${esc(subjectName)}…"></label>
    </div>

    <div class="shelf" id="shelf"></div>
    <button id="more" class="btn outline center" hidden>نمایش بیشتر</button>
  `
  $('#upload').onclick=upload

  function paint(){
    const q=norm(libQuery)
    const filtered=allBooks.filter(b=>(!libSubcat||subcategoryOf(b)===libSubcat)&&(!q||norm((b.path||'')+' '+b.title).includes(q)))
    $('#shelf').innerHTML=filtered.slice(0,limit).map(b=>bookCard(b,false)).join('')||'<div class="empty">منبعی با این فیلتر پیدا نشد.</div>'
    $('#more').hidden=limit>=filtered.length
    bookActions($('#shelf'))
  }

  $$('[data-sc]',root).forEach(btn=>btn.onclick=()=>{
    libSubcat=btn.dataset.sc
    limit=36
    $$('[data-sc]',root).forEach(el=>el.classList.toggle('on',el===btn))
    paint()
  })
  $('#subQuery').oninput=e=>{libQuery=e.target.value;limit=36;paint()}
  $('#more').onclick=()=>{limit+=36;paint()}
  paint()
}

function library(subjectParam=''){
  if(subjectParam){
    renderSubjectDetail(decodeURIComponent(subjectParam))
    return
  }
  const allBooks=books()
  const existingSubjects=new Set(allBooks.map(b=>b.subject))
  const groupedSet=new Set(SUBJECT_GROUPS.flatMap(g=>g.subjects))
  const extraSubjects=[...existingSubjects].filter(s=>!groupedSet.has(s)).sort(naturalCompare)

  const recent=recentBooks().find(b=>state.reading[b.id]?.time)
  const readingCount=allBooks.filter(b=>state.reading[b.id]).length
  const favCount=allBooks.filter(b=>state.favorites.includes(b.id)).length
  const addedCount=allBooks.filter(b=>state.added[b.id]).length

  root.innerHTML=`
    <div class="section top">
      <div>
        <h1>درس‌خوان و کتابخانه</h1>
        <p class="muted">${fa(allBooks.length)} منبع منظم در ${fa(existingSubjects.size)} درس کنکور ارشد</p>
      </div>
      ${addButton()}
    </div>

    ${locked()?`<button class="library-access" id="unlock">${icon('lock-keyhole',17)} ورود با رمز کتابخانه برای دسترسی به همهٔ منابع</button>`:''}

    <div class="lib-bar">
      <label class="search lib-search">${icon('search',19)}<input id="query" type="search" value="${esc(libQuery)}" placeholder="جستجوی فوری در همهٔ کتاب‌ها، جزوه‌ها و فصل‌ها…" aria-label="جستجوی کتاب"></label>
      <div class="chips lib-tabs">
        <button class="chip ${libTab==='subjects'?'on':''}" data-tab="subjects">${icon('layout-grid',15)} دسته‌بندی درس‌ها</button>
        <button class="chip ${libTab==='reading'?'on':''}" data-tab="reading">${icon('book-open',15)} در حال مطالعه (${fa(readingCount)})</button>
        <button class="chip ${libTab==='favorites'?'on':''}" data-tab="favorites">${icon('bookmark',15)} منتخب‌ها (${fa(favCount)})</button>
        ${addedCount?`<button class="chip ${libTab==='added'?'on':''}" data-tab="added">${icon('folder',15)} فایل‌های من (${fa(addedCount)})</button>`:''}
      </div>
    </div>

    ${shelf.unlocked&&!connection.active&&!bundled?`<label class="quality-choice"><input type="checkbox" id="originals"> دریافت کیفیت اصلی از Cloudflare</label>`:''}

    <div id="libContent"></div>
  `
  $('#upload').onclick=upload
  if($('#unlock'))$('#unlock').onclick=()=>{libTab='subjects';render()}
  if($('#originals')){
    $('#originals').checked=shelf.originals
    $('#originals').onchange=e=>shelf.originals=e.target.checked
  }

  function paintHub(){
    const box=$('#libContent')
    const q=norm(libQuery)
    // If user is searching OR selected reading/favorites/added, render flat filtered shelf
    if(q||libTab!=='subjects'){
      let list=recentBooks()
      if(libTab==='reading')list=list.filter(b=>state.reading[b.id])
      else if(libTab==='favorites')list=list.filter(b=>state.favorites.includes(b.id))
      else if(libTab==='added')list=list.filter(b=>state.added[b.id])
      if(q)list=list.filter(b=>norm((b.path||'')+' '+b.title+' '+b.subject).includes(q))
      box.innerHTML=`
        <div class="section"><h3>${q?`نتایج جستجو (${fa(list.length)})`:libTab==='reading'?'منابع در حال مطالعه':libTab==='favorites'?'منابع منتخب':'فایل‌های واردشدهٔ این دستگاه'}</h3></div>
        <div class="shelf" id="shelf">${list.slice(0,limit).map(b=>bookCard(b,true)).join('')||'<div class="empty">منبعی با این مشخصات پیدا نشد.</div>'}</div>
        <button id="more" class="btn outline center" ${limit>=list.length?'hidden':''}>نمایش بیشتر</button>
      `
      $('#more',box).onclick=()=>{limit+=36;paintHub()}
      bookActions($('#shelf',box),()=>{if(libTab==='favorites')paintHub()})
      return
    }

    // Subject Hub grouped into Konkoor 1406 buckets
    const groupsHtml=SUBJECT_GROUPS.map(grp=>{
      const subjects=(grp.id==='lang'?[...grp.subjects,...extraSubjects]:grp.subjects).filter(s=>existingSubjects.has(s))
      if(!subjects.length)return ''
      return `<section class="subject-group">
        <div class="subject-group-head">
          <h2>${esc(grp.title)}</h2>
          <span>${esc(grp.desc)}</span>
        </div>
        <div class="subject-grid">
          ${subjects.map(sub=>{
            const [,symbol,abbr,color]=topicOf(sub)
            const st=subjectStats(sub,allBooks)
            return `<a class="subject-card ${color}" href="#library/${encodeURIComponent(sub)}">
              <div class="subject-card-top">
                <div class="sub-badge ${color}">${icon(symbol,22)}<span dir="ltr">${abbr}</span></div>
                <span class="sub-count">${fa(st.count)} فایل</span>
              </div>
              <h3>${esc(sub)}</h3>
              <div class="sub-tags">${st.topTags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>
              <div class="sub-prog">
                <div class="bar"><span style="width:${st.pct}%"></span></div>
                <span>${st.readCount?fa(st.readCount)+' از '+fa(st.count)+' خوانده شده':'شروع مطالعه'}</span>
              </div>
            </a>`
          }).join('')}
        </div>
      </section>`
    }).join('')

    box.innerHTML=`
      ${recent?`<div class="continue-bar panel compact">
        <div class="continue-info">
          <span class="eyebrow">${icon('bookmark-check',14)} آخرین مطالعه</span>
          <h3>${esc(cleanBookTitle(recent))}</h3>
          <p>${esc(recent.subject)} · صفحهٔ ${fa(state.reading[recent.id].page)}${recent.total?' از '+fa(recent.total):''}</p>
        </div>
        <a class="btn" href="#read/${recent.id}">${icon('play',16)} ادامه</a>
      </div>`:''}
      ${groupsHtml||'<div class="empty">هنوز منبعی در کتابخانه نیست. فایل PDF اضافه کن یا رمز کتابخانه را وارد کن.</div>'}
    `
  }

  $$('[data-tab]',root).forEach(btn=>btn.onclick=()=>{
    libTab=btn.dataset.tab
    limit=36
    $$('[data-tab]',root).forEach(el=>el.classList.toggle('on',el===btn))
    paintHub()
  })
  $('#query').oninput=e=>{libQuery=e.target.value;limit=36;paintHub()}
  paintHub()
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
  const pill=$('#accountPill')
  if(pill){
    const active=connection.syncActive
    const label=connection.user
      ? connection.user.displayName
      : connection.active
        ? 'مالک'
        : (connection.profile&&connection.profile.id!=='default'?connection.profile.name:'ورود / حساب')
    pill.classList.toggle('linked',active)
    pill.title=connection.status
    pill.innerHTML=`${icon(connection.user?'user':connection.active?'shield-check':'users',17)}<span>${esc(label)}</span>${active?'<i class="sync-dot"></i>':''}`
  }
}

function accessPanel(defaultTab='account'){
  let panelTab=defaultTab
  const d=modal('حساب کاربری و همگام‌سازی','<div id="accModalBody"></div>')
  function drawModal(){
    const host=$('#accModalBody',d)
    host.innerHTML=`
      <div class="modes acc-tabs">
        <button type="button" data-atab="account" aria-pressed="${panelTab==='account'}">${icon('user',15)} حساب ابری (رایگان)</button>
        <button type="button" data-atab="profiles" aria-pressed="${panelTab==='profiles'}">${icon('users',15)} پروفایل محلی</button>
        <button type="button" data-atab="owner" aria-pressed="${panelTab==='owner'}">${icon('lock-keyhole',15)} مالک و آفلاین</button>
      </div>
      <div class="access-state"><b>وضعیت همگام‌سازی</b><span id="syncStatus" role="status"></span></div>
      ${panelTab==='account'?renderAccountTab():panelTab==='profiles'?renderProfilesTab():renderOwnerTab()}
    `
    statusLabel()
    $$('[data-atab]',host).forEach(b=>b.onclick=()=>{panelTab=b.dataset.atab;drawModal()})
    wireModalEvents(host)
  }

  function renderAccountTab(){
    if(connection.user){
      return `
        <div class="user-card">
          <div class="user-avatar">${icon('user',24)}</div>
          <div>
            <strong>${esc(connection.user.displayName)}</strong>
            <span dir="ltr">@${esc(connection.user.username)}</span>
          </div>
        </div>
        <p class="hint">پیشرفت مطالعه، یادداشت‌ها، کارنامه‌ها و فلش‌کارت‌های این حساب به‌صورت جداگانه روی Cloudflare D1 رایگان ذخیره و همگام‌سازی می‌شوند.</p>
        <div class="actions">
          <button id="nowSync" class="btn">${icon('refresh-cw',16)} همگام‌سازی الان</button>
          <button id="logoutBtn" class="btn outline">${icon('log-out',16)} خروج از حساب</button>
        </div>`
    }
    return `
      <div class="auth-switch">
        <button type="button" class="chip on" id="modeLogin">ورود</button>
        <button type="button" class="chip" id="modeRegister">ساخت حساب جدید</button>
      </div>
      <form id="authForm" class="auth-form">
        <label>نام کاربری (انگلیسی)<input id="authUser" dir="ltr" autocomplete="username" placeholder="مثلاً: hooman" required minlength="3" maxlength="32"></label>
        <label id="nameWrap" hidden>نام نمایشی (اختیاری)<input id="authName" placeholder="مثلاً: هومن" maxlength="60"></label>
        <label>رمز عبور<input id="authPass" type="password" dir="ltr" autocomplete="current-password" placeholder="حداقل ۶ کاراکتر" required minlength="6" maxlength="128"></label>
        <label id="inviteWrap" hidden>کد دعوت (در صورت وجود)<input id="authInvite" dir="ltr" placeholder="اختیاری"></label>
        <label id="migrateWrap" class="inline" hidden><input id="authMigrate" type="checkbox" checked> انتقال پیشرفت فعلی این دستگاه به حساب جدید</label>
        <p class="hint auth-err" id="authMsg" role="alert"></p>
        <button type="submit" class="btn" id="authSubmit">ورود به حساب</button>
      </form>
      <p class="hint">هر کاربر فضای پیشرفت، کارنامه و فلش‌کارت کاملاً جداگانه روی Cloudflare D1 رایگان دارد.</p>`
  }

  function renderProfilesTab(){
    return `
      <p class="hint">حتی بدون اینترنت یا حساب ابری، چند نفر می‌توانند روی همین مرورگر پروفایل و پیشرفت کاملاً جداگانه داشته باشند.</p>
      <div class="profile-list">
        ${connection.profiles.map(p=>`<div class="profile-row ${connection.profile?.id===p.id&&!connection.user?'active':''}">
          <span>${icon('user',16)} ${esc(p.name)}</span>
          <div class="actions">
            ${connection.profile?.id===p.id&&!connection.user?'<span class="badge">فعال</span>':`<button class="btn light" data-switch="${esc(p.id)}">انتخاب</button>`}
            ${p.id!=='default'?ib('trash-2','حذف پروفایل',`data-delprof="${esc(p.id)}"`):''}
          </div>
        </div>`).join('')}
      </div>
      <form id="newProfileForm" class="row-form">
        <input id="newProfileName" placeholder="نام کاربر جدید (مثلاً: سارا)" maxlength="40" required>
        <button class="btn" type="submit">${icon('plus',16)} ساخت پروفایل</button>
      </form>`
  }

  function renderOwnerTab(){
    return `
      ${connection.active?`
      <p>اتصال مالک فعال است. یادداشت‌ها، کارنامه‌ها و فلش‌کارت‌ها با فضای خصوصی Cloudflare همگام می‌شوند.</p>
      <label class="inline"><input id="lite" type="checkbox" ${quality.lite?'checked':''}> نسخهٔ سبک PDF برای اینترنت کند</label>
      <div class="actions"><button id="nowOwner" class="btn">${icon('refresh-cw',16)} همگام‌سازی</button><button id="disconnect" class="btn outline">قطع اتصال مالک</button></div>`:`
      <p>برای دسترسی کامل مالک به فایل‌های خصوصی، فایل <bdi>darsyar-access.json</bdi> را انتخاب کن.</p>
      <label class="picker btn">${icon('lock-keyhole',16)} انتخاب فایل اتصال مالک<input type="file" id="accessFile" accept=".json"></label>`}
      <p class="hint" id="accessMessage" role="status"></p>
      <details class="offline-box"><summary>استفاده از بستهٔ آفلاین (ZIP)</summary>
        <p class="hint">برای ذخیرهٔ آفلاین PDFها در این مرورگر، فایل ZIP بسته را انتخاب کن.</p>
        <div class="actions"><a target="_blank" rel="noopener" class="btn light" href="https://github.com/Hoomanghkhani/konkoor406/archive/refs/heads/main.zip">دریافت بستهٔ سبک</a>
        <label class="btn outline picker">وارد کردن ZIP<input id="bundleFile" type="file" accept=".zip"></label></div>
        <p id="bundleMessage" class="hint" role="status"></p>
      </details>`
  }

  function wireModalEvents(host){
    if(panelTab==='account'){
      if(connection.user){
        $('#nowSync',host).onclick=async()=>{await sync();statusLabel();toast('همگام‌سازی انجام شد.')}
        $('#logoutBtn',host).onclick=async()=>{await logoutUser();drawModal();render();toast('از حساب خارج شدی.')}
      }else{
        let isReg=false
        const setMode=reg=>{
          isReg=reg
          $('#modeLogin',host).classList.toggle('on',!reg)
          $('#modeRegister',host).classList.toggle('on',reg)
          $('#nameWrap',host).hidden=!reg
          $('#inviteWrap',host).hidden=!reg
          $('#migrateWrap',host).hidden=!reg
          $('#authSubmit',host).textContent=reg?'ساخت حساب و ورود':'ورود به حساب'
          $('#authMsg',host).textContent=''
        }
        $('#modeLogin',host).onclick=()=>setMode(false)
        $('#modeRegister',host).onclick=()=>setMode(true)
        $('#authForm',host).onsubmit=async e=>{
          e.preventDefault()
          const btn=$('#authSubmit',host), msg=$('#authMsg',host)
          btn.disabled=true
          msg.textContent='در حال ارتباط با سرور…'
          try{
            const username=$('#authUser',host).value
            const password=$('#authPass',host).value
            if(isReg){
              await registerUser({
                username,password,
                displayName:$('#authName',host).value,
                invite:$('#authInvite',host).value,
                migrateCurrent:$('#authMigrate',host).checked
              })
              toast('حساب کاربری ساخته شد و همگام‌سازی فعال شد.')
            }else{
              await loginUser({username,password})
              toast('با موفقیت وارد شدی.')
            }
            d.close()
            render()
          }catch(err){
            msg.textContent=err.message||'ارتباط با سرور برقرار نشد.'
          }finally{btn.disabled=false}
        }
      }
    }else if(panelTab==='profiles'){
      $$('[data-switch]',host).forEach(b=>b.onclick=async()=>{
        try{
          await switchLocalProfile(b.dataset.switch)
          d.close();render();toast('پروفایل تغییر کرد.')
        }catch(err){toast(err.message)}
      })
      $$('[data-delprof]',host).forEach(b=>b.onclick=()=>confirmBox('حذف پروفایل محلی','پیشرفت ذخیره‌شدهٔ این پروفایل محلی حذف می‌شود.','حذف',async()=>{
        await deleteLocalProfile(b.dataset.delprof)
        drawModal();render()
      },true))
      $('#newProfileForm',host).onsubmit=async e=>{
        e.preventDefault()
        try{
          await createLocalProfile($('#newProfileName',host).value)
          d.close();render();toast('پروفایل جدید ساخته و فعال شد.')
        }catch(err){toast(err.message)}
      }
    }else{
      const msg=$('#accessMessage',host)
      if(connection.active){
        $('#lite',host).onchange=e=>setLite(e.target.checked)
        $('#nowOwner',host).onclick=async()=>{await sync();statusLabel()}
        $('#disconnect',host).onclick=()=>confirmBox('قطع اتصال مالک','کلید از این مرورگر حذف می‌شود.','قطع اتصال',async()=>{
          await disconnect()
          if(pages&&!bundled){await transact('records','delete','library');if(!shelf.unlocked)catalog.books=[]}
          drawModal();render()
        })
      }else{
        $('#accessFile',host).onchange=async e=>{
          const file=e.target.files[0]
          if(!file)return
          e.target.disabled=true
          msg.textContent='در حال بررسی اتصال…'
          try{
            await connect(file)
            if(d.contains(msg))d.close()
            render();toast('اتصال مالک برقرار شد')
          }catch(error){
            msg.textContent=error instanceof SyntaxError?'این فایل، فایل اتصال درس‌یار نیست.':error.message
          }finally{e.target.value='';e.target.disabled=false}
        }
      }
      $('#bundleFile',host).onchange=async e=>{
        const file=e.target.files[0]
        if(!file)return
        const hint=$('#bundleMessage',host)
        e.target.disabled=true
        hint.textContent='در حال بررسی فایل…'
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
          render();toast(fa(count)+' فایل برای مطالعه آماده شد')
        }catch(error){hint.textContent=error.name==='QuotaExceededError'?'فضای مرورگر کافی نیست.':error.message}
        finally{e.target.value='';e.target.disabled=false}
      }
    }
  }
  drawModal()
}

function settings(){
  const d=modal('پشتیبان و داده‌ها',`
    <button class="link" id="accessSettings">${icon('users',18)} حساب کاربری و همگام‌سازی</button>
    <p>پشتیبان شامل یادداشت‌ها، منتخب‌ها، کارنامه‌ها و پیشرفت فلش‌کارت‌هاست.</p>
    <div class="actions"><button id="backup" class="btn">${icon('download')} دریافت پشتیبان</button>
    <label class="btn light picker">${icon('upload')} بازیابی<input type="file" id="restore" accept=".json"></label></div>
    <p><a class="link" target="_blank" rel="noopener" href="https://github.com/Hoomanghkhani/konkoor406/releases/tag/library-v1">${icon('external-link',17)} فایل‌های اصلی در مخزن خصوصی</a></p>`)
  $('#accessSettings').onclick=()=>accessPanel('account')
  $('#backup').onclick=()=>download('darsyar-backup.json',JSON.stringify({
    version:1,reading:state.reading,favorites:state.favorites,history:state.history,cards:state.cards||{},customCards:state.customCards||[]
  }))
  $('#restore').onchange=async e=>{
    try {
      const obj=JSON.parse(await e.target.files[0].text())
      if(obj.version!==1||!obj.reading||!Array.isArray(obj.history)||!Array.isArray(obj.favorites))throw Error()
      for(const [id,r] of Object.entries(obj.reading)){
        if(!/^(?:key-)?[a-f0-9]{64}$/.test(id)||!Array.isArray(r.bookmarks)||!r.notes||!r.marks||!Number.isInteger(r.page))throw Error()
      }
      if(!obj.history.every(x=>typeof x.id==='string'&&Array.isArray(x.items)&&Array.isArray(x.groups)&&x.answers&&x.flags))throw Error()
      confirmBox('بازیابی پشتیبان','یادداشت‌ها، منتخب‌ها، کارنامه‌ها و فلش‌کارت‌های فعلی با محتوای فایل جایگزین می‌شوند.','بازیابی',async()=>{
        for(const k of ['reading','favorites','history'])state[k]=obj[k]
        state.cards=obj.cards&&typeof obj.cards==='object'?obj.cards:{}
        state.customCards=Array.isArray(obj.customCards)?obj.customCards:[]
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
   <a class="logo" href="#home"><img src="logo.svg" width="40" height="40" alt="">درس‌یار</a>
   <nav class="main-nav" aria-label="بخش‌های اصلی">${tabs.map(([id,n,t])=>`<a href="#${id}" ${tab===id?'aria-current="page"':''}>${icon(n,18)}<span>${t}</span></a>`).join('')}</nav>
   <div class="utilities">
     <button type="button" class="account-pill" id="accountPill"></button>
     ${ib('settings','پشتیبان و تنظیمات','id="settings"')}
   </div>
  </div>${['exam','library'].includes(tab)?subnav(route):''}`
  if($('#lockShelf'))$('#lockShelf').onclick=async()=>{
    await lockShelf()
    if(!connection.active&&!bundled)catalog.books=[]
    libQuery=libSubcat=''
    libTab='subjects'
    go('library')
  }
  if(!full){$('#settings').onclick=settings;$('#accountPill').onclick=()=>accessPanel('account');statusLabel()}
  root.className=full?'':'wrap content'
  root.innerHTML='<div class="loading">در حال بارگذاری…</div>'
  try {
    expire()
    let done
    if(!catalog.keys.length&&(route==='archive'||(route==='exam'&&!state.session)))return libraryGate()
    switch(route){
      case 'library':if(locked()&&!(libTab==='added'&&books().length))signIn();else library(a);break
      case 'notes':notes();break
      case 'flashcards':renderFlashcards(root);break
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
    root.innerHTML=`<div class="empty">${esc(error.message)}<button class="btn" id="connectMissing">حساب کاربری و اتصال</button><a class="link" href="#home">بازگشت به خانه</a></div>`
    $('#connectMissing').onclick=()=>accessPanel('owner')
  }
}

try {
  await init()
  bundled=await transact('records','get','bundle-count')||0
  window.addEventListener('connection-change',statusLabel)
  window.addEventListener('access-needed',()=>accessPanel('owner'))
  window.addEventListener('study-updated',()=>{
    if(!$('#dialog').open&&['','#home','#notes','#library','#history','#flashcards'].includes(location.hash))render()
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
