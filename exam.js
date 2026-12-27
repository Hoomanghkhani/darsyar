import {$,$$,icon,fa,latin,esc,ib,option,go,toast,modal,confirmBox,date,fieldName} from './ui.js'
import {state,save,catalog,loadPdf} from './data.js'
import {groupsFor,question,score,grade,sample,parseKey} from './scoring.js'
const examKey=(field,year)=>catalog.keys.find(k=>k.field===field&&k.year===Number(year))
const title=k=>fieldName(k.field)+' '+fa(k.year)
const duration=ms=>fa([Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':'))
const percent=n=>n===null?'—':fa(Number(n.toFixed(2)))+'٪'
const statusText={right:'درست',wrong:'غلط',blank:'نزده',skip:'بدون امتیاز'}
const keyText=item=>item.missing?'صفحه در دسترس نیست':item.key?fa(item.key.split('').join(' یا '))+(item.positive?' · تأثیر مثبت':''):item.unknown?'بدون کلید':'حذف'
const keyUrl=k=>'#read/key-'+k.files[0].sha256
const sourceLinks=k=>k.files.map((file,i)=>`<a class="link" href="#read/${file.sha256}">دفترچه${k.files.length>1?' '+fa(i+1):''}</a>`).join('')+`<a class="link" href="${keyUrl(k)}">کلید PDF</a>`

export function archiveList(keys){
  return keys.length?`<div class="archive panel">${keys.map(k=>`<div class="archiveRow">
   <div class="rowheading"><div class="examicon ${k.field}">${icon(k.field==='ce'?'cpu':'network',23)}</div>
   <div><h3>${title(k)}</h3><span>${k.field==='ce'?'۱۲۷۷':'۱۲۷۶'}${k.preliminary?' · کلید اولیه':''}</span></div></div>
   <span>${icon('scroll-text',18)}${fa(k.answers.length)} سؤال</span>
   <span>${icon('clock-3',18)}${fa(k.minutes)} دقیقه</span>
   <div class="actions">${sourceLinks(k)}</div>
   <a class="btn light" href="#exam/${k.field}/${k.year}">انتخاب آزمون</a></div>`).join('')}</div>`:'<div class="empty">آزمونی پیدا نشد.</div>'
}

let preparing=false
// Parsed PDF handles are transient. Keep them out of the saved exam and the sync payload.
const prepared=new WeakMap()
function closePdfs(pdfs){
  for(const pdf of pdfs.values())pdf.then(doc=>doc.destroy()).catch(()=>{})
  pdfs.clear()
}

async function launch(config, triggerBtn=null){
  if(preparing||state.session)return
  preparing=true
  const page=location.hash
  const btn=triggerBtn||$('#design [type=submit]')||$('#reviewwrong')
  const label=btn?.innerHTML
  const review=$('.review')
  const pdfs=new Map()
  if(btn){btn.disabled=true;btn.textContent='آماده‌سازی دفترچه…'}
  review?.setAttribute('aria-busy','true')
  let ready=false
  try{
    // Preload the first question's booklet so even multi-year random mocks launch quickly.
    const firstSource=config.items[0]?.source
    if(firstSource){
      const pdf=loadPdf(firstSource)
      pdfs.set(firstSource,pdf)
      await pdf
      if(page!==location.hash||state.session){closePdfs(pdfs);return}
    }
    ready=true
  }catch{
    closePdfs(pdfs)
    if(page===location.hash)window.dispatchEvent(new Event('access-needed'))
    return
  }finally{
    preparing=false
    if(!ready)review?.removeAttribute('aria-busy')
    if(btn){btn.disabled=false;btn.innerHTML=label}
  }
  const start=Date.now()
  state.session={...config,id:crypto.randomUUID(),index:0,answers:{},flags:{},start,end:start+config.minutes*60000}
  prepared.set(state.session,pdfs)
  save()
  go('session')
}

function finish(auto){
  const s=state.session
  if(!s)return
  s.auto=auto
  s.finished=Math.min(s.end,Date.now())
  state.history.unshift(s)
  state.session=null
  save(s)
  return s.id
}

export function expire(){
  return state.session&&Date.now()>=state.session.end?finish(true):null
}

function compatiblePool(field){
  const sorted=catalog.keys.filter(k=>k.field===field).sort((a,b)=>b.year-a.year)
  const latest=sorted[0]
  if(!latest)return {latest:null,pool:[]}
  const pool=sorted.filter(k=>k.ends.length===latest.ends.length&&String(k.names)===String(latest.names))
  return {latest,pool:pool.length?pool:[latest]}
}

function seenKeys(){
  const set=new Set()
  for(const attempt of state.history.slice(0,12)){
    for(const item of attempt.items||[])set.add(item.year+':'+item.n+':'+item.source)
  }
  return set
}

function buildRandomMock(field, quickCount=0){
  const {latest,pool}=compatiblePool(field)
  if(!latest)return null
  const groups=groupsFor(latest).map(g=>({...g}))
  const seen=seenKeys()
  const totalTemplate=latest.answers.length
  const picked=[]
  let remaining=quickCount
  groups.forEach((g,idx)=>{
    const fullSize=g.end-g.start+1
    let target=fullSize
    if(quickCount>0){
      if(idx===groups.length-1)target=Math.max(1,remaining)
      else{
        target=Math.max(1,Math.round(quickCount*(fullSize/totalTemplate)))
        remaining=Math.max(1,remaining-target)
      }
    }
    const candidates=[]
    for(const k of pool){
      const kg=groupsFor(k)
      const sec=kg[idx]
      if(!sec)continue
      for(let n=sec.start;n<=sec.end;n++){
        const q=question(k,n,kg)
        if(!q.key||q.missing)continue
        candidates.push({...q,group:idx})
      }
    }
    const fresh=candidates.filter(q=>!seen.has(q.year+':'+q.n+':'+q.source))
    const old=candidates.filter(q=>seen.has(q.year+':'+q.n+':'+q.source))
    const takeFresh=sample(fresh,Math.min(target,fresh.length))
    const takeRest=takeFresh.length<target?sample(old,Math.min(target-takeFresh.length,old.length)):[]
    picked.push(...takeFresh,...takeRest)
  })
  // Re-index group start/end ranges to match the generated exam item positions
  let cursor=1
  const outGroups=groups.map((g,idx)=>{
    const count=picked.filter(x=>x.group===idx).length
    const start=cursor
    const end=Math.max(start,cursor+Math.max(1,count)-1)
    cursor+=count
    return {...g,start,end}
  })
  const yearsRange=pool.length>1?`${fa(pool.at(-1).year)} تا ${fa(pool[0].year)}`:fa(latest.year)
  const minutes=quickCount>0?Math.max(20,Math.round(picked.length*(latest.minutes/totalTemplate))):latest.minutes
  return {
    field,
    title:quickCount>0
      ?`آزمون کوتاه تصادفی · ${fieldName(field)}`
      :`شبیه‌ساز کنکور ${fieldName(field)} (تصادفی ${yearsRange})`,
    items:picked,
    groups:outGroups,
    minutes,
    split:null,
    penalty:1/3
  }
}

function recentMistakes(max=20){
  const seen=new Set(), list=[]
  let field='ce', groups=null
  for(const attempt of state.history){
    for(let i=0;i<(attempt.items||[]).length;i++){
      const item=attempt.items[i]
      if(grade(item,attempt.answers?.[i])!=='wrong')continue
      const key=item.year+':'+item.n+':'+item.source
      if(seen.has(key))continue
      seen.add(key)
      if(!groups){
        field=attempt.field
        groups=attempt.groups
      }
      if(attempt.field===field&&item.group<groups.length){
        list.push(item)
        if(list.length>=max)break
      }
    }
    if(list.length>=max)break
  }
  return {field,groups,items:list}
}

const numeric=(id,value,min,max,step=1)=>`<input type="number" id="${id}" value="${value}" min="${min}" max="${max}" step="${step}" required>`

export function setup(root,field='ce',year){
  if(state.session){
    root.innerHTML=`<div class="empty"><h1>آزمون ناتمام داری</h1><p>${esc(state.session.title)} · زمان‌سنج هنوز فعال است.</p><div class="actions"><a class="btn" href="#session">ادامهٔ آزمون</a>
      <button class="btn outline" id="end">پایان و تصحیح</button></div></div>`
    $('#end').onclick=()=>confirmBox('پایان آزمون','با پاسخ‌های فعلی کارنامه صادر می‌شود.','تحویل',()=>go('report/'+finish(false)))
    return
  }
  const ceInfo=compatiblePool('ce'), itInfo=compatiblePool('it')
  const wrongBank=recentMistakes(20)
  const explicitYear=Boolean(year)
  let exam=examKey(field,year)||catalog.keys.filter(k=>k.field===field).sort((a,b)=>b.year-a.year)[0]||catalog.keys[0]
  let mode='full'

  function renderPage(){
    const groups=groupsFor(exam)
    const fieldKeys=catalog.keys.filter(k=>k.field===exam.field).sort((a,b)=>b.year-a.year)
    const full=mode==='full',mixed=mode==='mix'
    const total=exam.answers.length
    const keyString=exam.answers.map((k,i)=>(k||'-')+(exam.positive.includes(i+1)?'+':'')).join(' ')
    const pool=fieldKeys.filter(k=>k.ends.length===exam.ends.length&&String(k.names)===String(exam.names)&&k.year<=exam.year)
    const ceYears=ceInfo.pool.length>1?`${fa(ceInfo.pool.at(-1).year)}–${fa(ceInfo.pool[0].year)}`:fa(ceInfo.latest?.year||'')
    const itYears=itInfo.pool.length>1?`${fa(itInfo.pool.at(-1).year)}–${fa(itInfo.pool[0].year)}`:fa(itInfo.latest?.year||'')

    root.innerHTML=`
      <section class="sim-hero">
        <div class="sim-hero-head">
          <div>
            <span class="eyebrow">${icon('shuffle',14)} شبیه‌ساز هوشمند کنکور ۱۴۰۶</span>
            <h1>آزمون شبیه‌ساز واقعی با یک کلیک</h1>
            <p>بدون نیاز به تنظیمات دستی؛ هر بار یک کنکور استاندارد و تصادفی از سؤالات واقعی سال‌های اخیر (با زمان‌بندی اصلی، ضرایب ۱۴۰۶ و نمرهٔ منفی یک‌سوم) برایت ساخته می‌شود.</p>
          </div>
          <a class="btn light" href="#archive">${icon('files',17)} آرشیو دفترچه‌ها</a>
        </div>

        <div class="sim-cards">
          ${ceInfo.latest?`<article class="sim-card ce">
            <div class="sim-card-top">
              <div class="examicon ce">${icon('cpu',24)}</div>
              <span class="sim-code">کد ۱۲۷۷</span>
            </div>
            <h2>شبیه‌ساز کنکور مهندسی کامپیوتر</h2>
            <p>ترکیب تصادفی و بدون تکرار از <b>${fa(ceInfo.pool.length)} دورهٔ اخیر (${ceYears})</b> دقیقاً مطابق بودجه‌بندی ۶ بخشی کنکور ارشد.</p>
            <div class="sim-specs">
              <span>${icon('scroll-text',15)} ${fa(ceInfo.latest.answers.length)} سؤال واقعی</span>
              <span>${icon('clock-3',15)} ${fa(ceInfo.latest.minutes)} دقیقه</span>
              <span>${icon('target',15)} نمره منفی ۱/۳</span>
            </div>
            <button class="btn sim-go" id="simCeFull">${icon('play',18)} شروع شبیه‌سازی کنکور کامپیوتر</button>
          </article>`:''}

          ${itInfo.latest?`<article class="sim-card it">
            <div class="sim-card-top">
              <div class="examicon it">${icon('network',24)}</div>
              <span class="sim-code">کد ۱۲۷۶</span>
            </div>
            <h2>شبیه‌ساز کنکور فناوری اطلاعات (IT)</h2>
            <p>ترکیب تصادفی و بدون تکرار از <b>${fa(itInfo.pool.length)} دورهٔ اخیر (${itYears})</b> دقیقاً مطابق بودجه‌بندی ۴ بخشی کنکور IT.</p>
            <div class="sim-specs">
              <span>${icon('scroll-text',15)} ${fa(itInfo.latest.answers.length)} سؤال واقعی</span>
              <span>${icon('clock-3',15)} ${fa(itInfo.latest.minutes)} دقیقه</span>
              <span>${icon('target',15)} نمره منفی ۱/۳</span>
            </div>
            <button class="btn sim-go" id="simItFull">${icon('play',18)} شروع شبیه‌سازی کنکور IT</button>
          </article>`:''}
        </div>

        <div class="sim-quick">
          <div class="sim-quick-label">${icon('zap',16)} آزمون‌های سریع و هدفمند</div>
          <div class="sim-quick-row">
            ${ceInfo.latest?`<button class="quick-btn" id="simCeQuick">
              <strong>آزمون کوتاه کامپیوتر (۲۰ سؤال)</strong>
              <span>حدود ۴۰ دقیقه · تصادفی از همهٔ بخش‌ها</span>
            </button>`:''}
            ${itInfo.latest?`<button class="quick-btn" id="simItQuick">
              <strong>آزمون کوتاه IT (۲۰ سؤال)</strong>
              <span>حدود ۴۵ دقیقه · تصادفی از همهٔ بخش‌ها</span>
            </button>`:''}
            <button class="quick-btn ${wrongBank.items.length?'':'muted-btn'}" id="simWrong" ${wrongBank.items.length?'':'disabled'}>
              <strong>مرور هوشمند غلط‌های قبلی</strong>
              <span>${wrongBank.items.length?`${fa(wrongBank.items.length)} سؤال غلط ذخیره‌شده در کارنامه‌ها`:'پس از اولین آزمون فعال می‌شود'}</span>
            </button>
          </div>
        </div>
      </section>

      <details class="panel advanced-exam" id="advancedExam" ${explicitYear?'open':''}>
        <summary>${icon('settings-2',18)} انتخاب یک سال مشخص یا تنظیمات پیشرفتهٔ آزمون ${explicitYear?`<span class="badge">${title(exam)}</span>`:''}</summary>
        <form class="setup" id="design">
          <div class="adv-left">
            <div class="modes">${[['full','دفترچهٔ کامل یک سال'],['range','تمرین مبحثی'],['mix','ترکیب دلخواه سال‌ها']].map(([m,t])=>`<button type="button" data-mode="${m}" aria-pressed="${m===mode}">${t}</button>`).join('')}</div>
            <div class="fields">
              <label>رشته<select id="field">${['ce','it'].map(f=>option(f,fieldName(f),f===exam.field)).join('')}</select></label>
              <label>${mixed?'آخرین سال':'سال آزمون'}<select id="year">${fieldKeys.map(k=>option(k.year,fa(k.year),exam.year===k.year)).join('')}</select></label>
            </div>
            ${mixed?`<fieldset class="years"><legend>دفترچه‌های هم‌ساختار</legend>${pool.map((k,i)=>`<label><input type="checkbox" name="years" value="${k.year}" ${i<3?'checked':''}>${fa(k.year)}</label>`).join('')}</fieldset>`:''}
            ${!full?`<div class="fields"><label>بخش<select id="part"><option value="-1">همهٔ بخش‌ها</option>${groups.map((g,i)=>option(i,g.name)).join('')}</select></label>
            <label>تعداد سؤال ${numeric('amount',15,1,1000)}</label></div>
            ${!mixed?`<div class="fields"><label>از سؤال ${numeric('from',1,1,total)}</label><label>تا سؤال ${numeric('to',total,1,total)}</label></div>
            <label class="inline"><input type="checkbox" id="random" checked> انتخاب تصادفی از بازه</label>`:''}`:''}
            <div class="section"><h3>ضرایب بخش‌ها</h3></div>
            <div class="weights">${groups.map((g,i)=>`<div><label for="w${i}">${g.name}<small>${mixed?'':fa(g.start)+' تا '+fa(g.end)}</small></label>
            ${numeric('w'+i,g.weight,0,100,.1)}</div>`).join('')}</div>
            ${mixed?'':`<details class="key-editor"><summary>ویرایش کلید و مرز بخش‌ها</summary>
            <input id="ends" dir="ltr" aria-label="مرز بخش‌ها" value="${exam.ends.join(' ')}">
            <textarea id="keys" dir="ltr" rows="4" aria-label="کلید پاسخ">${keyString}</textarea>
            <div class="actions">${sourceLinks(exam)}</div></details>`}
          </div>
          <aside class="adv-right summary">
            <h3>${mixed?'آزمون ترکیبی':title(exam)}</h3>
            <p class="hint" id="available"></p>
            <label>زمان آزمون به دقیقه ${numeric('minutes',full?exam.minutes:25,1,600)}</label>
            <label>جریمهٔ پاسخ غلط<select id="penalty">
              <option value="third">یک‌سوم نمرهٔ مثبت</option><option value="0">بدون نمرهٔ منفی</option><option value=".25">یک‌چهارم نمرهٔ مثبت</option><option value=".5">نصف نمرهٔ مثبت</option>
            </select></label>
            <button class="btn" type="submit">${icon('play',17)} شروع آزمون انتخابی</button>
          </aside>
        </form>
      </details>
    `

    // 1-Click Random Simulators
    $('#simCeFull')?.addEventListener('click', e => {
      const cfg=buildRandomMock('ce',0)
      if(cfg)launch(cfg, e.currentTarget)
    })
    $('#simItFull')?.addEventListener('click', e => {
      const cfg=buildRandomMock('it',0)
      if(cfg)launch(cfg, e.currentTarget)
    })
    $('#simCeQuick')?.addEventListener('click', e => {
      const cfg=buildRandomMock('ce',20)
      if(cfg)launch(cfg, e.currentTarget)
    })
    $('#simItQuick')?.addEventListener('click', e => {
      const cfg=buildRandomMock('it',20)
      if(cfg)launch(cfg, e.currentTarget)
    })
    $('#simWrong')?.addEventListener('click', e => {
      if(!wrongBank.items.length)return
      launch({
        field:wrongBank.field,
        title:'مرور غلط‌های قبلی · '+fieldName(wrongBank.field),
        groups:wrongBank.groups,
        items:wrongBank.items,
        minutes:Math.max(10,wrongBank.items.length*2),
        split:null,
        penalty:1/3
      }, e.currentTarget)
    })

    // Advanced custom/specific-year handlers
    const val=id=>Number($('#'+id).value)
    const choose=()=>{
      const years=mixed?$$('[name=years]:checked').map(el=>examKey(exam.field,el.value)):[exam]
      const rows=years.flatMap(k=>k.answers.map((_,i)=>question(k,i+1,k===exam?groups:groupsFor(k))))
      if(full)return rows
      return rows.filter(x=>x.key&&!x.missing&&(val('part')<0||x.group===val('part'))&&(mixed||(x.n>=val('from')&&x.n<=val('to'))))
    }
    const showAvailable=()=>{
      const n=choose().length
      $('#available').textContent=fa(n)+(full?' سؤال در دفترچه':' سؤال قابل انتخاب')
      if(!full)$('#amount').max=Math.max(1,n)
    }
    showAvailable()
    $('#field').onchange=e=>{exam=catalog.keys.filter(k=>k.field===e.target.value).sort((a,b)=>b.year-a.year)[0];renderPage()}
    $('#year').onchange=e=>{exam=examKey(exam.field,e.target.value);renderPage()}
    $$('[data-mode]').forEach(x=>x.onclick=()=>{mode=x.dataset.mode;renderPage();$('#advancedExam').open=true})
    if(!full)$('#part').onchange=()=>{
      const g=groups[val('part')]
      if(!mixed){$('#from').value=g?.start||1;$('#to').value=g?.end||total}
      $('#amount').value=Math.min(val('amount'),choose().length)||1
      showAvailable()
    }
    $('#design').oninput=showAvailable
    $('#design').onsubmit=e=>{
      e.preventDefault()
      if(!mixed){
        const ends=latin($('#ends').value).trim().split(/[\s,،]+/).map(Number)
        if(ends.length!==groups.length||ends.at(-1)!==total||!ends.every((end,i)=>Number.isInteger(end)&&end>(ends[i-1]||0)))return toast('مرز بخش‌ها باید صعودی و تا آخرین سؤال باشد.')
        groups.forEach((g,i)=>{g.start=(ends[i-1]||0)+1;g.end=ends[i]})
        const parsed=parseKey(latin($('#keys').value),total)
        if(!parsed)return toast('کلید باید دقیقاً '+fa(total)+' پاسخ معتبر داشته باشد.')
        exam={...exam,...parsed}
      }
      groups.forEach((g,i)=>g.weight=val('w'+i))
      const candidates=choose()
      const amount=full?total:val('amount')
      if(amount>candidates.length||!candidates.length)return toast('سؤال کافی در بازه یا سال‌های انتخابی نیست.')
      const items=full?candidates:(mixed||$('#random').checked?sample(candidates,amount):candidates.slice(0,amount))
      if(!items.some(x=>groups[x.group]?.weight>0&&x.key))return toast('حداقل یک بخش انتخاب‌شده باید ضریب مثبت و کلید داشته باشد.')
      const minutes=val('minutes')
      const split=full&&exam.bookletMinutes?.length===2?minutes*exam.bookletMinutes[0]/exam.minutes:null
      launch({field:exam.field,title:mixed?'ترکیبی · '+fieldName(exam.field):title(exam)+(full?'':' · تمرین'),items,groups,minutes,split,penalty:$('#penalty').value==='third'?1/3:val('penalty')})
    }
    if(explicitYear)$('#advancedExam')?.scrollIntoView({behavior:'smooth',block:'start'})
  }
  renderPage()
}

// Coordinates refer to the layout of the scanned page, keyed by global question number.
// An older catalog may not include them. Keep the full booklet available for context.
function boundsFor(item){
  if(item.missing)return null
  const box=catalog.positions?.[item.source.slice(0,16)]?.[item.n]
  if(!Array.isArray(box)||box.length!==2)return null
  const [top,bottom]=box
  return Number.isFinite(top)&&Number.isFinite(bottom)&&top>=0&&top<bottom&&bottom<=1?box:null
}

function viewer(host,attempt){
  const pdfs=prepared.get(attempt)||new Map()
  prepared.delete(attempt)
  let disposed=false,run=0,zoom=1,task,original,current,file,box,focused=false
  let rendered=null
  host.innerHTML=`<div class="pagebar">
   <button id="backpage" aria-label="صفحهٔ قبل" title="صفحهٔ قبل">${icon('chevron-right',17)}<span>صفحهٔ قبل</span></button>
   <span id="pagenum" aria-live="polite"></span>
   <button id="nextpage" aria-label="صفحهٔ بعد" title="صفحهٔ بعد"><span>صفحهٔ بعد</span>${icon('chevron-left',17)}</button>
   <button id="viewMode" hidden></button>
   <div class="actions">${ib('zoom-out','کوچک‌تر','id="out"')}${ib('zoom-in','بزرگ‌تر','id="in"')}${ib('maximize','اندازهٔ اصلی','id="fit"')}</div>
  </div><div class="paper"></div>`
  const paper=$('.paper',host),mode=$('#viewMode',host)
  const size=()=>{
    const canvas=$('canvas',paper)
    if(!canvas||!rendered||!paper.clientWidth)return
    const src=rendered.canvas
    const first=focused?Math.floor(box[0]*src.height):0
    const end=focused?Math.ceil(box[1]*src.height):src.height
    const height=end-first
    // Draw from the high-resolution original on every zoom, never from a prior crop.
    const width=Math.min(src.width,Math.ceil(paper.clientWidth*zoom*devicePixelRatio))
    canvas.style.width=zoom*100+'%'
    if(canvas.width===width)return
    canvas.width=width
    canvas.height=Math.max(1,Math.round(width*height/src.width))
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(src,0,first,src.width,height,0,0,width,canvas.height)
  }
  const resize=new ResizeObserver(size)
  resize.observe(paper)
  $('#in',host).onclick=()=>{zoom=Math.min(3,zoom+.25);size()}
  $('#out',host).onclick=()=>{zoom=Math.max(.5,zoom-.25);size()}
  $('#fit',host).onclick=()=>{zoom=1;size()}
  paper.ondblclick=e=>{
    if(e.target.tagName!=='CANVAS')return
    const canvas=e.target,rect=canvas.getBoundingClientRect()
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
    zoom=zoom===1?2:1
    size()
    const next=canvas.getBoundingClientRect()
    paper.scrollLeft+=next.left+x*next.width-e.clientX
    paper.scrollTop+=next.top+y*next.height-e.clientY
  }
  $('#backpage',host).onclick=()=>draw(current-1,false)
  $('#nextpage',host).onclick=()=>draw(current+1,false)
  mode.onclick=()=>draw(original.page,!focused,original.missing)

  async function draw(page,focus,missing=false) {
    const id=++run
    task?.cancel()
    task=null
    current=page
    focused=!!(focus&&box&&current===original.page)
    paper.classList.toggle('focused',focused)
    mode.hidden=!box&&current===original.page
    mode.textContent=focused?'صفحهٔ کامل':box?'فقط سؤال':'صفحهٔ سؤال'
    mode.title=focused?'نمایش کل صفحهٔ دفترچه':'بازگشت به سؤال '+fa(original.printed)
    const splitAt=examKey(attempt.field,original.year)?.secondAt
    const splitPage=splitAt&&attempt.split&&!attempt.finished?file.starts.indexOf(splitAt)+1:0
    const first=splitPage&&original.stage===1?splitPage:1
    const last=splitPage&&original.stage===0?splitPage-1:file.starts.findLastIndex(n=>n>0)+1
    $('#backpage',host).disabled=page<=first
    $('#nextpage',host).disabled=page>=last
    $('#pagenum',host).textContent=fa(page)+' از '+fa(last)
    if(missing){paper.innerHTML='<div class="empty">این سؤال در نسخهٔ موجود نیست و نمره ندارد.</div>';return}
    const source=file.sha256
    try {
      // Adjacent questions on the same scan share a single rendered page.
      if(rendered?.source!==source||rendered.page!==page){
        rendered=null
        paper.innerHTML='<div class="loading">در حال نمایش صفحه…</div>'
        if(!pdfs.has(source))pdfs.set(source,loadPdf(source))
        const pdf=await pdfs.get(source)
        if(disposed||id!==run)return
        const pg=await pdf.getPage(page)
        if(disposed||id!==run)return
        const canvas=document.createElement('canvas')
        const viewport=pg.getViewport({scale:1850/pg.getViewport({scale:1}).width})
        canvas.width=Math.ceil(viewport.width)
        canvas.height=Math.ceil(viewport.height)
        task=pg.render({canvasContext:canvas.getContext('2d'),viewport})
        await task.promise
        if(disposed||id!==run)return
        task=null
        rendered={source,page,canvas}
        pg.cleanup()
      }
      const canvas=document.createElement('canvas')
      canvas.width=0
      canvas.setAttribute('aria-label',focused?'سؤال '+fa(original.printed)+' دفترچهٔ '+fa(original.year):'صفحهٔ '+fa(page)+' دفترچه')
      paper.replaceChildren(canvas)
      size()
      paper.scrollTop=0
      paper.scrollLeft=0
    } catch(e) {
      if(id===run&&!disposed) {
        pdfs.get(source)?.then(doc=>doc.destroy()).catch(()=>{})
        pdfs.delete(source)
        rendered=null
        paper.innerHTML='<div class="empty">بارگذاری صفحه انجام نشد.<button class="btn">تلاش مجدد</button></div>'
        $('button',paper).onclick=()=>draw(page,focus)
        console.error(e)
      }
    }
  }
  return {
    select(item){
      if(original===item)return
      const keepPage=!box&&!original?.missing&&!item.missing&&original?.source===item.source&&
        current===item.page&&original.page===item.page&&rendered
      original=item
      box=boundsFor(item)
      if(!box&&keepPage)return
      file=examKey(attempt.field,item.year)?.files.find(f=>f.sha256===item.source)
      if(!file){
        run++
        task?.cancel()
        $('.pagebar',host).hidden=true
        paper.textContent='دفترچه یافت نشد'
        return
      }
      $('.pagebar',host).hidden=false
      draw(item.page,true,item.missing)
    },
    close(){
      disposed=true
      resize.disconnect()
      task?.cancel()
      rendered=null
      closePdfs(pdfs)
    }
  }
}

function questionLabel(item) {
  return `سؤال ${esc(fa(item.printed))} دفترچهٔ ${esc(fa(item.year))}${item.printed!==item.n?' · بخش دوم':''}`
}

export async function runExam(root){
  const s=state.session
  if(!s){go('history');return}
  let filter='all',part=s.split&&Date.now()>=s.start+s.split*60000?1:0
  const allowed=item=>!s.split||item.stage===part
  const partIndex=()=>s.items.findIndex(allowed)
  if(!allowed(s.items[s.index]))s.index=partIndex()
  root.innerHTML=`<div class="session">
   <div class="examhead">
    ${ib('x','خروج و ادامه در زمانی دیگر','id="leave"')}<strong>${esc(s.title)}</strong>
    <div class="timer">${icon('timer')}<b dir="ltr" id="clock"></b></div>
    <button class="btn" id="finish">تحویل آزمون</button>
   </div>
   <div class="playarea">
    <div class="viewer"></div>
    <aside class="answers panel">
     <div id="selection"></div>
     <div class="sheethead"><h3>پاسخ‌نامه</h3><span id="donecount"></span></div>
     <div class="modes" id="filters">${[['all','همه'],['blank','نزده'],['flag','نشان‌دار']].map(([m,t])=>`<button data-filter="${m}" aria-pressed="${m===filter}">${t}</button>`).join('')}</div>
     <div class="numbers"></div>
    </aside>
   </div>
  </div>`
  const v=viewer($('.viewer'),s)
  function jump(i) {
    if(!s.items[i]||!allowed(s.items[i]))return
    s.index=i
    update()
  }
  function update(){
    if(!state.session)return
    const i=s.index,x=s.items[i]
    $('#selection').innerHTML=`
      <div class="sheethead"><h2>سؤال ${fa(i+1)} <small>از ${fa(s.items.length)}</small></h2>
       ${ib('flag','نشان‌گذاری برای مرور',`id="flag" aria-pressed="${!!s.flags[i]}"`)}</div>
      <p class="hint">${questionLabel(x)} · ${esc(s.groups[x.group].name)}</p>
      <div class="choices">${[1,2,3,4].map(n=>`<button data-choice="${n}" aria-label="گزینهٔ ${fa(n)}" aria-pressed="${s.answers[i]===n}" ${x.missing?'disabled':''}>${fa(n)}</button>`).join('')}</div>
      <div class="navques"><button id="prev" ${i&&allowed(s.items[i-1])?'':'disabled'}>قبلی</button>
       <button id="clear" ${s.answers[i]?'':'disabled'}>پاک کردن</button>
       <button id="next" ${s.items[i+1]&&allowed(s.items[i+1])?'':'disabled'}>بعدی</button></div>`
    $('#flag').onclick=()=>{s.flags[i]=!s.flags[i];update()}
    $('#clear').onclick=()=>{delete s.answers[i];update()}
    $('#prev').onclick=()=>jump(i-1)
    $('#next').onclick=()=>jump(i+1)
    $$('[data-choice]').forEach(btn=>btn.onclick=()=>{if(Date.now()>=s.end)return tick();s.answers[i]=Number(btn.dataset.choice);update()})
    $('#donecount').textContent=fa(Object.keys(s.answers).length)+' پاسخ'+(s.split?' · دفترچهٔ '+fa(part+1):'')
    $('.numbers').innerHTML=s.items.map((item,k)=>{
      if(!allowed(item)||(filter==='blank'&&s.answers[k])||(filter==='flag'&&!s.flags[k]))return ''
      return `<button data-index="${k}" class="${s.answers[k]?'answered':''} ${s.flags[k]?'flagged':''}" aria-current="${k===i}">${fa(k+1)}</button>`
    }).join('')||'<p class="hint">سؤالی در این فهرست نیست.</p>'
    $$('[data-index]').forEach(b=>b.onclick=()=>jump(+b.dataset.index))
    const current=$('.numbers [aria-current=true]')
    if(current){
      const list=current.parentElement
      list.scrollTop=Math.max(0,current.getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop-list.clientHeight/2)
    }
    v.select(x)
    save()
  }
  $$('[data-filter]').forEach(btn=>btn.onclick=()=>{
    filter=btn.dataset.filter
    $$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)))
    update()
  })
  $('#leave').onclick=()=>confirmBox('خروج موقت','پاسخ‌ها ذخیره شده‌اند و زمان‌سنج ادامه دارد.','خروج',()=>go('home'))
  $('#finish').onclick=()=>confirmBox('تحویل آزمون',fa(Object.keys(s.answers).length)+' پاسخ داده‌ای و '+fa(s.items.length-Object.keys(s.answers).length)+' سؤال بی‌پاسخ مانده است. بعد از تحویل، امکان تغییر پاسخ‌ها نیست.','تحویل و دیدن کارنامه',()=>go('report/'+finish(false)))
  const tick=()=>{
    if(!state.session)return
    const done=expire()
    if(done){go('report/'+done);return}
    if(s.split&&!part&&Date.now()>=s.start+s.split*60000){
      part=1
      s.index=partIndex()
      $('#filters button').click()
      toast('زمان دفترچهٔ اول تمام شد. دفترچهٔ دوم شروع شد.')
    }
    const left=(s.split&&!part?s.start+s.split*60000:s.end)-Date.now()
    const clock=$('#clock',root)
    if(clock){clock.textContent=duration(Math.max(0,left+999));clock.parentNode.classList.toggle('urgent',left<300000)}
  }
  function shortcut(e){
    if($('#dialog').open||e.ctrlKey||e.altKey||e.metaKey)return
    const key=latin(e.key)
    if(/^[1-4]$/.test(key))$('[data-choice="'+key+'"]')?.click()
    if(key==='ArrowLeft')$('#next')?.click()
    if(key==='ArrowRight')$('#prev')?.click()
    if(key==='Delete')$('#clear')?.click()
  }
  update()
  tick()
  const timer=setInterval(tick,500)
  window.addEventListener('keydown',shortcut)
  return ()=>{clearInterval(timer);window.removeEventListener('keydown',shortcut);v.close()}
}

export function history(root){
  root.innerHTML=`<div class="section top"><h1>کارنامه‌های من</h1><a class="btn" href="#exam">شبیه‌ساز کنکور</a></div>
    ${state.history.length?`<div class="archive panel">${state.history.map(s=>{
      const stats=score(s)
      return `<div class="archiveRow historyRow"><div class="rowheading"><div class="examicon">${icon('clipboard-check')}</div><div><h3>${esc(s.title)}</h3><span>${date(s.finished)}</span></div></div>
        <span>${fa(s.items.length)} سؤال</span><strong dir="ltr">${percent(stats.rate)}</strong>
        <a class="btn light" href="#report/${esc(s.id)}">دیدن کارنامه</a>
        ${ib('trash-2','حذف کارنامه',`data-delete="${esc(s.id)}"`)}</div>`
    }).join('')}</div>`:'<div class="empty">'+icon('chart-column-big',38)+'بعد از تحویل اولین آزمون، کارنامهٔ تحلیلی اینجا ثبت می‌شود.</div>'}`
  $$('[data-delete]').forEach(btn=>btn.onclick=()=>confirmBox('حذف کارنامه','این کارنامه از مرورگر حذف می‌شود.','حذف',()=>{
    state.history=state.history.filter(x=>x.id!==btn.dataset.delete);save();history(root)
  },true))
}

export function report(root,id){
  const s=state.history.find(x=>x.id===id)
  if(!s){go('history');return}
  const a=score(s)
  const status=i=>grade(s.items[i],s.answers[i])
  const mistakes=s.items.filter((x,i)=>status(i)==='wrong')
  const rows=a.sections.map(g=>`<tr><td>${esc(g.name)}</td><td>${esc(fa(g.weight))}</td><td>${fa(g.right)}</td><td>${fa(g.wrong)}</td><td>${fa(g.blank)}</td><td>${fa(g.skip)}</td><td dir="ltr">${percent(g.rate)}</td></tr>`).join('')
  root.innerHTML=`<div class="section top"><h1>کارنامهٔ ${esc(s.title)}</h1><a class="link" href="#history">همهٔ کارنامه‌ها</a></div>
   <div class="panel">
    <div class="stats"><div><b dir="ltr">${percent(a.rate)}</b>میانگین وزنی</div>
    ${Object.entries(statusText).map(([k,t])=>`<div class="${k}"><b>${fa(a[k])}</b>${t}</div>`).join('')}
    <div><b dir="ltr">${duration(s.finished-s.start)}</b>${s.auto?'تحویل خودکار':'زمان سپری‌شده'}</div></div>
    <div class="tablewrap"><table><thead><tr><th>بخش</th><th>ضریب</th><th>درست</th><th>غلط</th><th>نزده</th><th>خارج از نمره</th><th>درصد</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hint">هر درست یک امتیاز، هر غلط ${s.penalty===1/3?'یک‌سوم':fa(s.penalty)} امتیاز منفی. سؤال با تأثیر مثبت فقط در صورت پاسخ درست در صورت و مخرج کسر می‌آید. میانگین وزنی بر پایهٔ ضرایب تمرینی است.</p>
   </div>
   <div class="section"><h2>مرور پاسخ‌ها</h2><div class="actions">${mistakes.length&&!state.session?'<button class="btn" id="reviewwrong">تمرین غلط‌ها</button>':''}
   <select id="reviewfilter" aria-label="فیلتر پاسخ‌ها"><option value="">همه</option>${Object.entries(statusText).map(([v,t])=>option(v,t)).join('')}<option value="flag">نشان‌دار</option></select></div></div>
   <div class="review"><div class="panel" id="results"></div><div class="viewer"></div></div>`
  const v=viewer($('.viewer'),s)
  const draw=()=>{
    const f=$('#reviewfilter').value
    $('#results').innerHTML=s.items.map((x,i)=>{
      const result=status(i)
      if(f&&!(f==='flag'?s.flags[i]:f===result))return ''
      return `<button class="result" data-result="${i}"><strong>${fa(i+1)}. ${questionLabel(x)} ${s.flags[i]?icon('flag',15):''}</strong>
       <span class="${result}">${statusText[result]}</span><span>پاسخ تو ${esc(fa(s.answers[i]||'—'))}</span><span>کلید ${esc(keyText(x))}</span></button>`
    }).join('')||'<p>موردی پیدا نشد.</p>'
    const list=$$('[data-result]')
    list.forEach(btn=>btn.onclick=()=>{
      list.forEach(el=>el.setAttribute('aria-current',String(btn===el)))
      v.select(s.items[+btn.dataset.result])
    })
    $('.review .viewer').hidden=!list.length
    list[0]?.click()
  }
  if($('#reviewwrong'))$('#reviewwrong').onclick=()=>confirmBox('تمرین غلط‌ها',fa(mistakes.length)+' سؤال با زمان '+fa(mistakes.length*2)+' دقیقه شروع می‌شود.','شروع',()=>launch({field:s.field,title:'مرور خطاها · '+fieldName(s.field),groups:s.groups,items:mistakes,minutes:mistakes.length*2,penalty:s.penalty}))
  $('#reviewfilter').onchange=draw
  draw()
  return ()=>v.close()
}
