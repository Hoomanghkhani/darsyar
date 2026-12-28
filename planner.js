import {state,save} from './data.js'
import {$,$$,icon,fa,esc,toast,modal} from './ui.js'
import {RAW_MISSIONS} from './planner-data.js'

const DAY_MS=24*60*60*1000
const KONKOOR_ISO='2027-05-06'

export const ALL_SUBJECTS=[
  'مبانی برنامه‌سازی',
  'ساختمان داده و طراحی الگوریتم',
  'سیستم‌عامل',
  'مدار منطقی',
  'معماری کامپیوتر',
  'پایگاه داده',
  'شبکه‌های کامپیوتری',
  'هوش مصنوعی',
  'مهندسی نرم‌افزار',
  'نظریه زبان‌ها و ماشین‌ها',
  'اصول و مبانی مدیریت',
  'ریاضیات گسسته',
  'آمار و احتمال مهندسی',
  'ریاضی عمومی',
  'جبر خطی',
  'زبان انگلیسی'
]

// Konkoor Arshad 1406 priority matrix per track (1=حیاتی ضریب ۴, 2=مهم رتبه‌ساز, 3=تکمیلی کم‌ضرر)
const SUBJECT_META={
  'مبانی برنامه‌سازی':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'پایهٔ مشترک ساختمان داده و الگوریتم'},
  'ساختمان داده و طراحی الگوریتم':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'بیشترین سهم سؤال و تراز در هر دو رشته'},
  'سیستم‌عامل':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'پرتکرار و مستقیم با تست‌های استاندارد'},
  'مدار منطقی':{both:1,ce:1,it:3,weight:'ضریب ۴ (۱۲۷۷)',note:'در کامپیوتر حیاتی، در IT بدون ضریب مستقیم'},
  'معماری کامپیوتر':{both:1,ce:1,it:3,weight:'ضریب ۴ (۱۲۷۷)',note:'در کامپیوتر حیاتی، در IT قابل چشم‌پوشی'},
  'پایگاه داده':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'پربازده و قابل درصد بالا در زمان کم'},
  'شبکه‌های کامپیوتری':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'ستون اصلی هر دو کنکور کامپیوتر و IT'},
  'هوش مصنوعی':{both:1,ce:1,it:1,weight:'ضریب ۴/۲ تخصصی',note:'شامل جستجو، منطق و یادگیری ماشین'},
  'مهندسی نرم‌افزار':{both:2,ce:2,it:1,weight:'ضریب ۴ (۱۲۷۶) / ۲ (۱۲۷۷)',note:'در IT حیاتی، در کامپیوتر رتبه‌ساز'},
  'نظریه زبان‌ها و ماشین‌ها':{both:2,ce:2,it:3,weight:'ضریب ۴/۲ (۱۲۷۷)',note:'رتبه‌ساز کامپیوتر؛ در IT کم‌ضرر'},
  'اصول و مبانی مدیریت':{both:2,ce:3,it:1,weight:'ضریب ۲ اختصاصی IT',note:'تست‌های پرتکرار و ساده برای قبولی IT'},
  'ریاضیات گسسته':{both:2,ce:2,it:2,weight:'ضریب ۲ پایه',note:'گراف و ترکیبیات همپوشان با الگوریتم'},
  'آمار و احتمال مهندسی':{both:2,ce:2,it:2,weight:'ضریب ۲ پایه',note:'قابل درصد گرفتن با تمرین تیپ‌های پرتکرار'},
  'ریاضی عمومی':{both:3,ce:3,it:3,weight:'ضریب ۲ (حجیم)',note:'در کمبود وقت، فصل‌های پرتکرار را بخوان یا رد کن'},
  'جبر خطی':{both:3,ce:3,it:3,weight:'ضریب ۲ (محدود)',note:'فقط در صورت رسیدن به بودجه؛ آسیب حذف پایین'},
  'زبان انگلیسی':{both:3,ce:3,it:3,weight:'ضریب ۲ (مترویی)',note:'فقط در مسیر و مترو بدون گرفتن وقت دروس تخصصی'}
}

const PHASES=[
  {id:1,title:'فاز ۱ · پی‌ریزی ستون‌های مشترک',range:'هفته ۱ تا ۵ (۳۵ روز)',weeks:[1,5],desc:'تسلط و تست‌زنی کامل C++، سیستم‌عامل، ساختمان داده، مدار منطقی و گسسته'},
  {id:2,title:'فاز ۲ · تکمیل تخصصی‌های سنگین',range:'هفته ۶ تا ۱۰ (۳۵ روز)',weeks:[6,10],desc:'الگوریتم پیشرفته، معماری کامپیوتر، پایگاه داده، شبکه‌ها و آمار + شبیه‌ساز ۱۳۹۸'},
  {id:3,title:'فاز ۳ · تخصصی‌های رتبه‌ساز و پوشش IT',range:'هفته ۱۱ تا ۱۴ (۲۸ روز)',weeks:[11,14],desc:'هوش مصنوعی و ML شریف، مهندسی نرم‌افزار، نظریه زبان‌ها، مدیریت، ریاضی ۲ و جبر خطی'},
  {id:4,title:'فاز ۴ · جمع‌بندی برق‌آسای ۱۶ درس',range:'هفته ۱۵ تا ۱۶ (۱۴ روز)',weeks:[15,16],desc:'مرور سریع هر ۱۶ درس + دفترچه غلط‌ها + شبیه‌ساز کامل ۱۴۰۰ و ۱۴۰۱'},
  {id:5,title:'فاز ۵ · ماراتن شبیه‌سازی کنکورهای واقعی',range:'هفته ۱۷ تا شب کنکور (۱۷ روز)',weeks:[17,19],desc:'۶ دفترچهٔ کامل ۱۴۰۲ تا ۱۴۰۵ (کامپیوتر و IT) + تحلیل خط‌به‌خط + تورق نهایی'}
]

function todayIso(){
  const d=new Date()
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0')
  return `${y}-${m}-${day}`
}

function isoToLocalMidnight(iso){
  const [y,m,d]=(iso||todayIso()).split('-').map(Number)
  return new Date(y,(m||1)-1,d||1).getTime()
}

function addDaysIso(iso, delta){
  const d=new Date(isoToLocalMidnight(iso)+delta*DAY_MS)
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0')
  return `${y}-${m}-${day}`
}

function formatDuration(mins){
  const m=Math.max(0,Math.round(mins))
  if(m<60)return `${fa(m)} دقیقه`
  const h=Math.floor(m/60), rem=m%60
  return rem?`${fa(h)} ساعت و ${fa(rem)} دقیقه`:`${fa(h)} ساعت`
}

function ensurePlanner(){
  if(!state.planner||typeof state.planner!=='object'){
    state.planner={
      track:'both',
      startDate:todayIso(),
      dailyHours:2.5,
      done:{},
      skipped:{},
      progress:{},
      custom:[],
      updated:Date.now()
    }
  }
  const p=state.planner
  if(!['both','ce','it'].includes(p.track))p.track='both'
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.startDate||''))p.startDate=todayIso()
  if(!Number.isFinite(p.dailyHours)||p.dailyHours<0.5||p.dailyHours>12)p.dailyHours=2.5
  p.done=p.done&&typeof p.done==='object'?p.done:{}
  p.skipped=p.skipped&&typeof p.skipped==='object'?p.skipped:{}
  p.progress=p.progress&&typeof p.progress==='object'?p.progress:{}
  p.custom=Array.isArray(p.custom)?p.custom:[]
  return p
}

export function subjectPriority(subject, track='both'){
  return SUBJECT_META[subject]?.[track]??2
}

function taskPct(p, id){
  if(p.done?.[id])return 100
  const v=p.progress?.[id]
  return Number.isFinite(v)?Math.max(0,Math.min(99,Math.round(v))):0
}

function buildTasks(p){
  const track=p.track
  const built=RAW_MISSIONS.map(([id,day,subject,title,slot,minutes,explicitPrio,target])=>{
    const subPrio=subjectPriority(subject,track)
    const priority=explicitPrio && subPrio===explicitPrio ? explicitPrio : (explicitPrio===3 ? 3 : subPrio)
    return {
      id,
      day,
      week:Math.floor(day/7)+1,
      subject,
      title,
      slot,
      minutes,
      priority,
      target:target||`#library/${encodeURIComponent(subject)}`,
      custom:false
    }
  })
  const customs=(p.custom||[]).filter(t=>!t.deleted).map(t=>({
    id:t.id,
    day:t.dueDay,
    week:Math.floor(t.dueDay/7)+1,
    subject:t.subject,
    title:t.title,
    slot:t.slot,
    minutes:t.minutes,
    priority:t.priority,
    target:`#library/${encodeURIComponent(t.subject)}`,
    custom:true
  }))
  return [...built,...customs]
}

function dayIndex(p){
  const diff=Math.floor((isoToLocalMidnight(todayIso())-isoToLocalMidnight(p.startDate))/DAY_MS)
  return Math.max(0,diff)
}

function daysToKonkoor(){
  return Math.max(0,Math.ceil((isoToLocalMidnight(KONKOOR_ISO)-isoToLocalMidnight(todayIso()))/DAY_MS))
}

function computeStreak(doneMap){
  const days=new Set()
  for(const ts of Object.values(doneMap||{})){
    if(!Number.isFinite(ts)||ts<=0)continue
    const d=new Date(ts)
    days.add(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)
  }
  if(!days.size)return 0
  let streak=0
  let cursor=todayIso()
  if(!days.has(cursor))cursor=addDaysIso(cursor,-1)
  while(days.has(cursor)){
    streak++
    cursor=addDaysIso(cursor,-1)
  }
  return streak
}

function sortMissions(list){
  const slotRank={metro:0,deep:1,exam:2}
  return [...list].sort((a,b)=>a.priority-b.priority||(a.day-b.day)||(slotRank[a.slot]-slotRank[b.slot]))
}

function weightedPct(p, list){
  if(!list.length)return 0
  let totalMin=0, doneMin=0
  for(const t of list){
    const w=t.minutes||30
    totalMin+=w
    doneMin+=w*(taskPct(p,t.id)/100)
  }
  return totalMin?Math.round(100*doneMin/totalMin):0
}

function analyze(p){
  const tasks=buildTasks(p)
  const today=dayIndex(p)
  const done=p.done||{}, skipped=p.skipped||{}
  const isDone=t=>!!done[t.id]
  const isSkipped=t=>!!skipped[t.id]&&!done[t.id]

  const todayTasks=sortMissions(tasks.filter(t=>t.day===today&&!isSkipped(t)))
  const overdue=sortMissions(tasks.filter(t=>t.day<today&&!isDone(t)&&!isSkipped(t)))
  const upcoming=sortMissions(tasks.filter(t=>t.day>today&&!isDone(t)&&!isSkipped(t)))

  const todayDone=todayTasks.filter(isDone).length
  const todayTotal=todayTasks.length
  const todayMinsTotal=todayTasks.reduce((s,t)=>s+t.minutes,0)
  const todayMinsDone=todayTasks.reduce((s,t)=>s+Math.round(t.minutes*taskPct(p,t.id)/100),0)
  const todayPct=todayMinsTotal?Math.round(100*todayMinsDone/todayMinsTotal):(todayTotal?100:0)

  const todayP1=todayTasks.filter(t=>t.priority===1)
  const todayP1Done=todayP1.filter(isDone).length
  const p1Pct=todayP1.length?weightedPct(p,todayP1):100

  const overdueP1=overdue.filter(t=>t.priority===1)
  const overdueP2=overdue.filter(t=>t.priority===2)
  const overdueP3=overdue.filter(t=>t.priority===3)

  const activeTasks=tasks.filter(t=>!isSkipped(t))
  const totalDone=activeTasks.filter(isDone).length
  const totalInProgress=activeTasks.filter(t=>!isDone(t)&&taskPct(p,t.id)>0).length
  const overallPct=weightedPct(p,activeTasks)
  const totalHours=Math.round(activeTasks.reduce((s,t)=>s+t.minutes,0)/60)
  const doneHours=+(activeTasks.reduce((s,t)=>s+t.minutes*(taskPct(p,t.id)/100),0)/60).toFixed(1)
  const remainingMins=activeTasks.reduce((s,t)=>s+t.minutes*(1-taskPct(p,t.id)/100),0)
  const leftDays=daysToKonkoor()
  const neededMinsPerDay=leftDays>0?Math.ceil(remainingMins/leftDays):0
  const streak=computeStreak(done)

  // Dynamic Konkoor Coach Message
  let coach={tone:'steady',badge:'برنامهٔ امروز آماده است',title:'',body:'',action:null}
  if(overdueP1.length>0){
    coach={
      tone:'warn',
      badge:`هشدار دوستانه · ${fa(overdueP1.length)} حیاتی عقب‌افتاده`,
      title:'نگران نباش؛ اول ستون‌های ضریب ۴ رو نجات بده!',
      body:`الان ${fa(overdueP1.length)} ماموریت حیاتی (P1) عقب افتاده${overdueP3.length?` و ${fa(overdueP3.length)} مورد کم‌ضرر (P3) هم تو صف مونده`:''}. برای رسیدن مطمئن به کنکور بدون استرس، ${overdueP3.length?'تسک‌های P3 رو حذف کن و ':''}امروز اول P1ها رو ببند (حتی نیمه‌کاره شد درصدش رو ثبت کن!).`,
      action:overdueP3.length?'rescue':'realign'
    }
  }else if(todayTotal>0&&todayDone===todayTotal){
    coach={
      tone:'great',
      badge:streak>1?`روند ${fa(streak)} روزه فعال`:'تارگت امروز تکمیل شد',
      title:`دمت گرم! تمام ${formatDuration(todayMinsTotal)} مطالعهٔ امروزت ۱۰۰٪ بسته شد 🏆`,
      body:'با همین ریتم دقیقاً تا ۱۵ اردیبهشت کل ۱۶ درس + ۸ شبیه‌ساز کنکور رو می‌بندی! الان استراحت کن تا مطالعاتت تثبیت شه.',
      action:null
    }
  }else if(todayP1.length>0&&todayP1Done===todayP1.length&&todayDone<todayTotal){
    coach={
      tone:'great',
      badge:'ایمنی کنکور امروز: ۱۰۰٪',
      title:'عالیه! همهٔ ستون‌های ضریب ۴ امروزت بسته شد 🛡️',
      body:`تا الان ${formatDuration(todayMinsDone)} از ${formatDuration(todayMinsTotal)} امروز رو رفتی و دروس حیاتی کاملاً امن شدند. اگر انرژی داشتی بقیه رو بزن، وگرنه آسیب کنکورت صفره!`,
      action:null
    }
  }else if(todayMinsDone>0){
    const remMins=Math.max(0,todayMinsTotal-todayMinsDone)
    coach={
      tone:'steady',
      badge:`${fa(todayPct)}٪ از برنامهٔ امروز انجام شد`,
      title:'عالی داری میری جلو؛ ریتمت رو حفظ کن 🔥',
      body:`تا الان ${formatDuration(todayMinsDone)} از هدف امروزت ثبت شده و فقط ${formatDuration(remMins)} باقی مونده تا امروزت کامل شه. می‌تونی پیشرفت هر تسک رو مرحله‌به‌مرحله (۲۵٪ تا ۱۰۰٪) ثبت کنی!`,
      action:null
    }
  }else if(overdueP2.length+overdueP3.length>0){
    coach={
      tone:'steady',
      badge:'بدون عقب‌افتادگی حیاتی',
      title:'خیالت راحت؛ هیچ درس ضریب ۴ی عقب نیفتاده 👌',
      body:`فقط ${fa(overdueP2.length+overdueP3.length)} تسک رتبه‌ساز یا کم‌ضرر از روزهای قبل مونده. اول ماموریت‌های P1 امروز (${formatDuration(todayMinsTotal)}) رو بزن، بعد اگر وقت شد سراغ اون‌ها برو.`,
      action:overdueP3.length?'rescue':null
    }
  }else{
    coach={
      tone:'steady',
      badge:`روز ${fa(Math.min(today+1,129))} از ۱۲۹ · هدف امروز ${formatDuration(todayMinsTotal)}`,
      title:'برنامهٔ امروزت دقیقاً اندازهٔ ۲+ ساعت چیده شده 🎯',
      body:`برای رسیدن کامل به کنکور ۱۶ اردیبهشت، میانگین مورد نیاز الان ${formatDuration(neededMinsPerDay)} در روز است. از اولین ماموریت P1 شروع کن و با دکمه‌های ۲۵٪ تا ۱۰۰٪ پیشرفتت رو زنده ثبت کن!`,
      action:null
    }
  }

  const nextMission=overdueP1[0]||todayTasks.find(t=>!isDone(t))||overdue[0]||upcoming[0]||null

  return {
    tasks,today,todayTasks,overdue,upcoming,
    todayDone,todayTotal,todayMinsTotal,todayMinsDone,todayPct,
    todayP1,todayP1Done,p1Pct,
    overdueP1,overdueP2,overdueP3,
    totalDone,totalInProgress,totalActive:activeTasks.length,
    overallPct,totalHours,doneHours,leftDays,neededMinsPerDay,streak,
    coach,nextMission
  }
}

export function plannerSummary(){
  const p=ensurePlanner()
  const a=analyze(p)
  return {
    track:p.track,
    todayDone:a.todayDone,
    todayTotal:a.todayTotal,
    todayMinsDone:a.todayMinsDone,
    todayMinsTotal:a.todayMinsTotal,
    todayPct:a.todayPct,
    overdueP1:a.overdueP1.length,
    overdueTotal:a.overdue.length,
    streak:a.streak,
    overallPct:a.overallPct,
    coach:a.coach,
    nextMission:a.nextMission
  }
}

const PRIO_LABEL={
  1:['P1 حیاتی','ضریب ۴ · اولویت اول','p1'],
  2:['P2 مهم','رتبه‌ساز','p2'],
  3:['P3 کم‌ضرر','قابل تعویق در کمبود وقت','p3']
}

const SLOT_LABEL={
  metro:['مسیر / مترو','train'],
  deep:['مطالعه عمیق','book-open-text'],
  exam:['آزمون و تست','clipboard-list']
}

function feedbackForProgress(task, pct, after){
  if(pct===0)return 'پیشرفت ماموریت به ۰٪ برگشت.'
  if(pct<100){
    const rem=Math.max(5,Math.round(task.minutes*(100-pct)/100))
    return `⏱️ ${fa(pct)}٪ ماموریت ثبت شد — حدود ${fa(rem)} دقیقه دیگه مونده تا کامل شه!`
  }
  if(after.todayTotal>0&&after.todayDone===after.todayTotal){
    return `🏆 شاهکار! ۱۰۰٪ برنامهٔ امروز (${formatDuration(after.todayMinsTotal)}) تکمیل شد${after.streak>1?` · روند ${fa(after.streak)} روزه!`:'!'}`
  }
  if(task.priority===1){
    if(after.todayP1.length>0&&after.todayP1Done===after.todayP1.length){
      return '🛡️ آفرین! همهٔ ستون‌های ضریب ۴ امروز بسته شد — ایمنی کنکور امروز ۱۰۰٪!'
    }
    return '🔥 دمت گرم! یک ماموریت حیاتی ضریب ۴ تیک خورد.'
  }
  if(task.priority===2)return '✨ عالی! یک درس رتبه‌ساز تو رو یه پله جلو انداخت.'
  return '👍 کارت درسته! امتیاز اضافهٔ تکمیلی گرفتی.'
}

let activeView='today'

export function renderPlanner(host){
  const p=ensurePlanner()

  function setTaskProgress(id, pct, taskObj){
    const cur=taskPct(p,id)
    const next=(pct===cur)?0:pct
    if(next>=100){
      p.done[id]=Date.now()
      delete p.progress[id]
      delete p.skipped[id]
    }else if(next>0){
      delete p.done[id]
      delete p.skipped[id]
      p.progress[id]=next
    }else{
      delete p.done[id]
      delete p.progress[id]
    }
    p.updated=Date.now()
    save()
    const after=analyze(p)
    toast(feedbackForProgress(taskObj,next,after))
    paint()
  }

  function skipTask(id){
    p.skipped[id]=Date.now()
    delete p.done[id]
    delete p.progress[id]
    p.updated=Date.now()
    save()
    toast('ماموریت کم‌ضرر رد شد تا روی دروس حیاتی تمرکز کنی.')
    paint()
  }

  function restoreSkipped(){
    p.skipped={}
    p.updated=Date.now()
    save()
    toast('همهٔ ماموریت‌های ردشده به برنامه برگشتند.')
    paint()
  }

  function deleteCustom(id){
    const item=p.custom.find(t=>t.id===id)
    if(item)item.deleted=true
    delete p.done[id]
    delete p.skipped[id]
    delete p.progress[id]
    p.updated=Date.now()
    save()
    toast('تسک شخصی حذف شد.')
    paint()
  }

  function rescueMode(a){
    let n=0
    for(const t of a.overdueP3){
      p.skipped[t.id]=Date.now()
      delete p.progress[t.id]
      n++
    }
    p.updated=Date.now()
    save()
    toast(n?`⚡ حالت نجات فعال شد: ${fa(n)} تسک کم‌ضرر (P3) حذف شد تا فقط روی ضریب ۴ها تمرکز کنی!`:'تسک P3 عقب‌افتاده‌ای وجود ندارد.')
    paint()
  }

  function realignFromToday(a){
    const firstUndone=a.overdueP1[0]||a.overdueP2[0]||a.overdue[0]
    if(!firstUndone){
      toast('برنامه کاملاً روی ریل است!')
      return
    }
    p.startDate=addDaysIso(todayIso(),-firstUndone.day)
    p.updated=Date.now()
    save()
    toast('🎯 برنامه هوشمندانه از امروز بازتنظیم شد — بدون عقب‌افتادگی ادامه بده!')
    paint()
  }

  function openAddTaskModal(todayIdx){
    const d=modal('افزودن ماموریت شخصی',`
      <form id="addTaskForm" class="auth-form">
        <label>عنوان ماموریت
          <input id="tkTitle" placeholder="مثلاً: حل ۲۰ تست صفحه‌بندی سیستم‌عامل" required maxlength="200">
        </label>
        <label>درس مرتبط
          <select id="tkSubject">${ALL_SUBJECTS.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
        </label>
        <div class="tm-form-row">
          <label>اولویت کنکوری
            <select id="tkPrio">
              <option value="1">P1 · حیاتی (ضریب ۴)</option>
              <option value="2">P2 · مهم (رتبه‌ساز)</option>
              <option value="3">P3 · تکمیلی (کم‌ضرر)</option>
            </select>
          </label>
          <label>بازهٔ مطالعه
            <select id="tkSlot">
              <option value="deep">مطالعه عمیق / قلم‌به‌دست</option>
              <option value="metro">مسیر / مترو (سبک)</option>
              <option value="exam">آزمون و تست زمان‌دار</option>
            </select>
          </label>
        </div>
        <div class="tm-form-row">
          <label>مدت تقریبی (دقیقه)
            <input id="tkMin" type="number" min="10" max="240" step="5" value="45" required>
          </label>
          <label>زمان انجام
            <select id="tkDue">
              <option value="${todayIdx}">امروز</option>
              <option value="${todayIdx+1}">فردا</option>
              <option value="${todayIdx+2}">پس‌فردا</option>
            </select>
          </label>
        </div>
        <button type="submit" class="btn" style="margin-top:6px">${icon('plus',17)} ثبت در تسک‌مستر</button>
      </form>
    `)
    $('#addTaskForm',d).onsubmit=e=>{
      e.preventDefault()
      const title=$('#tkTitle',d).value.trim()
      if(!title)return
      const subject=$('#tkSubject',d).value
      const priority=Number($('#tkPrio',d).value)||1
      const slot=$('#tkSlot',d).value
      const minutes=Math.min(240,Math.max(10,Number($('#tkMin',d).value)||45))
      const dueDay=Number($('#tkDue',d).value)||todayIdx
      const id='ct_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)
      p.custom.unshift({id,title,subject,priority,slot,minutes,dueDay,created:Date.now()})
      p.updated=Date.now()
      save()
      d.close()
      toast('ماموریت شخصی به صف اضافه شد ✅')
      paint()
    }
  }

  function openPlanSettings(){
    const skippedCount=Object.keys(p.skipped||{}).length
    const d=modal('تنظیمات تسک‌مستر',`
      <form id="planCfg" class="auth-form">
        <label>تاریخ شروع برنامه (میلادی)
          <input id="cfgStart" type="date" value="${esc(p.startDate)}" required>
        </label>
        <label>ساعت مطالعهٔ هدف روزانه
          <input id="cfgHours" type="number" min="1" max="12" step="0.5" value="${p.dailyHours}" required>
        </label>
        <div class="actions" style="margin-top:6px">
          <button type="submit" class="btn">${icon('check',17)} ذخیره تنظیمات</button>
          ${skippedCount?`<button type="button" class="btn light" id="restoreSkp">برگرداندن ${fa(skippedCount)} تسک ردشده</button>`:''}
        </div>
      </form>
    `)
    $('#planCfg',d).onsubmit=e=>{
      e.preventDefault()
      const sd=$('#cfgStart',d).value
      const hrs=Number($('#cfgHours',d).value)
      if(/^\d{4}-\d{2}-\d{2}$/.test(sd))p.startDate=sd
      if(Number.isFinite(hrs)&&hrs>=0.5&&hrs<=12)p.dailyHours=hrs
      p.updated=Date.now()
      save()
      d.close()
      toast('تنظیمات برنامه ذخیره شد.')
      paint()
    }
    if($('#restoreSkp',d))$('#restoreSkp',d).onclick=()=>{d.close();restoreSkipped()}
  }

  function taskCard(t, isOverdue=false){
    const pct=taskPct(p,t.id)
    const checked=pct===100
    const partial=pct>0&&pct<100
    const [pLabel,pHint,pCls]=PRIO_LABEL[t.priority]
    const [slotTxt]=SLOT_LABEL[t.slot]||['مطالعه']
    const openLabel=t.target.startsWith('#flashcards')?'فلش‌کارت':t.target==='#exam'?'شبیه‌ساز':'منبع درس'
    return `<article class="tm-task ${pCls} ${checked?'done':''} ${partial?'inprog':''} ${isOverdue?'overdue':''}">
      <button type="button" class="tm-check" data-prog="${esc(t.id)}" data-val="${checked?0:100}" aria-pressed="${checked}" aria-label="${checked?'برداشتن تیک':'تکمیل ماموریت'}">
        ${checked?icon('check',16):partial?`<span class="tm-chk-pct">${fa(pct)}٪</span>`:''}
      </button>
      <div class="tm-task-body">
        <div class="tm-task-badges">
          <span class="tm-prio ${pCls}" title="${esc(pHint)}">${pLabel}</span>
          <span class="tm-subj">${esc(t.subject)}</span>
          <span class="tm-slot ${t.slot}">${t.slot==='metro'?'🚇 ':t.slot==='exam'?'📝 ':'📚 '}${slotTxt}</span>
          <span class="tm-min">${fa(t.minutes)} دقیقه</span>
          ${partial?`<span class="tm-doing">در حال انجام · ${fa(pct)}٪</span>`:''}
          ${isOverdue?`<span class="tm-late">عقب‌افتاده</span>`:''}
        </div>
        <h3>${esc(t.title)}</h3>
        <div class="tm-task-prog">
          <div class="tm-mini-bar"><span style="width:${pct}%"></span></div>
          <div class="tm-steps" role="group" aria-label="درصد پیشرفت تسک">
            ${[25,50,75,100].map(v=>`<button type="button" class="tm-step ${pct>=v?'on':''} ${pct===v?'exact':''}" data-prog="${esc(t.id)}" data-val="${v}" title="ثبت ${fa(v)}٪ پیشرفت">${fa(v)}٪</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="tm-task-actions">
        <a class="tm-open" href="${esc(t.target)}" title="رفتن مستقیم به منبع">${openLabel} ${icon('chevron-left',15)}</a>
        ${!checked&&(t.priority===3||isOverdue)&&!t.custom?`<button type="button" class="tm-skip" data-skip="${esc(t.id)}" title="رد کردن کم‌ضرر (کمترین آسیب کنکور)">${icon('x',15)}</button>`:''}
        ${t.custom?`<button type="button" class="tm-skip" data-del="${esc(t.id)}" title="حذف تسک شخصی">${icon('trash-2',15)}</button>`:''}
      </div>
    </article>`
  }

  function paint(){
    const a=analyze(p)
    const metroToday=a.todayTasks.filter(t=>t.slot==='metro')
    const deepToday=a.todayTasks.filter(t=>t.slot!=='metro')
    const taskIndex=new Map(a.tasks.map(t=>[t.id,t]))

    let bodyHtml=''
    if(activeView==='today'){
      const upcomingPreview=a.upcoming.slice(0,4)
      bodyHtml=`
        ${a.overdue.length?`
          <section class="tm-rescue panel">
            <div class="tm-rescue-head">
              <div>
                <span class="tm-rescue-kicker">${icon('circle-alert',16)} صف عقب‌افتاده‌ها (${fa(a.overdue.length)} مورد)</span>
                <p>حیاتی (P1): <b>${fa(a.overdueP1.length)}</b> · مهم (P2): <b>${fa(a.overdueP2.length)}</b> · کم‌ضرر (P3): <b>${fa(a.overdueP3.length)}</b></p>
              </div>
              <div class="tm-rescue-btns">
                ${a.overdueP3.length?`<button type="button" class="btn outline" id="btnRescue">${icon('zap',16)} حالت نجات (حذف P3ها)</button>`:''}
                <button type="button" class="btn light" id="btnRealign">${icon('refresh-cw',16)} بازتنظیم از امروز</button>
              </div>
            </div>
            <div class="tm-list">${a.overdue.slice(0,8).map(t=>taskCard(t,true)).join('')}</div>
            ${a.overdue.length>8?`<p class="hint" style="margin-top:8px">و ${fa(a.overdue.length-8)} مورد قدیمی‌تر دیگر (با «بازتنظیم از امروز» همه مرتب روی تقویم پخش می‌شوند).</p>`:''}
          </section>
        `:''}

        <section class="tm-section">
          <div class="tm-sec-head">
            <div>
              <h2>ماموریت‌های امروز (${formatDuration(a.todayMinsTotal)})</h2>
              <span class="muted">مرتب‌شده از حیاتی‌ترین (ضریب ۴) تا کم‌ضررترین — پیشرفت هر تسک را با ۲۵٪ تا ۱۰۰٪ ثبت کن</span>
            </div>
            <span class="tm-pill">${fa(a.todayMinsDone)} از ${fa(a.todayMinsTotal)} دقیقه (${fa(a.todayPct)}٪)</span>
          </div>

          ${a.todayTasks.length?`
            ${deepToday.length?`
              <div class="tm-group-label deep">📚 مطالعهٔ عمیق و تست (قلم‌به‌دست · ${fa(deepToday.length)} ماموریت · ${fa(deepToday.reduce((s,t)=>s+t.minutes,0))} دقیقه)</div>
              <div class="tm-list">${deepToday.map(t=>taskCard(t,false)).join('')}</div>
            `:''}
            ${metroToday.length?`
              <div class="tm-group-label metro">🚇 سبک · مناسب مترو و مسیر (${fa(metroToday.length)} ماموریت · ${fa(metroToday.reduce((s,t)=>s+t.minutes,0))} دقیقه)</div>
              <div class="tm-list">${metroToday.map(t=>taskCard(t,false)).join('')}</div>
            `:''}
          `:`
            <div class="empty tm-rest">
              ${icon('sparkles',30)}
              <h3>کل ۱۲۹ روز برنامه را پشت سر گذاشتی!</h3>
              <p>می‌تونی تسک‌های مرور شخصی اضافه کنی یا از تب «برنامهٔ ۱۹ هفته‌ای» مباحث باقی‌مانده را مرور کنی.</p>
            </div>
          `}
        </section>

        ${upcomingPreview.length?`
          <section class="tm-section">
            <div class="tm-sec-head">
              <div>
                <h2>قدم‌های بعدی (پیش‌نمایش فردا)</h2>
                <span class="muted">اگر امروز بیشتر از ۲ ساعت وقت گذاشتی، از همین حالا جلو بزن!</span>
              </div>
            </div>
            <div class="tm-list">${upcomingPreview.map(t=>taskCard(t,false)).join('')}</div>
          </section>
        `:''}
      `
    }else if(activeView==='subjects'){
      const cards=ALL_SUBJECTS
        .map(sub=>{
          const prio=subjectPriority(sub,p.track)
          const subTasks=a.tasks.filter(t=>t.subject===sub&&!p.skipped[t.id])
          const doneCnt=subTasks.filter(t=>p.done[t.id]).length
          const pct=weightedPct(p,subTasks)
          const hours=+(subTasks.reduce((s,t)=>s+t.minutes,0)/60).toFixed(1)
          const meta=SUBJECT_META[sub]||{weight:'',note:''}
          return {sub,prio,total:subTasks.length,done:doneCnt,pct,hours,meta}
        })
        .sort((x,y)=>x.prio-y.prio||y.hours-x.hours)

      bodyHtml=`
        <section class="tm-section">
          <div class="tm-sec-head">
            <div>
              <h2>نقشهٔ اولویت و بودجه‌بندی تمام ۱۶ درس (${fa(a.totalHours)} ساعت کل)</h2>
              <span class="muted">چیدمان هوشمند بر اساس رشتهٔ انتخاب‌شده — درصد هر درس با پیشرفت جزئی تسک‌ها هم زنده به‌روز می‌شود</span>
            </div>
          </div>
          <div class="tm-subj-grid">
            ${cards.map(c=>{
              const [pLabel,,pCls]=PRIO_LABEL[c.prio]
              return `<article class="tm-subj-card ${pCls}">
                <div class="tm-subj-top">
                  <span class="tm-prio ${pCls}">${pLabel}</span>
                  <span class="tm-weight">${esc(c.meta.weight)} · ${fa(c.hours)} ساعت</span>
                </div>
                <h3>${esc(c.sub)}</h3>
                <p>${esc(c.meta.note)}</p>
                <div class="tm-subj-prog">
                  <div class="bar"><span style="width:${c.pct}%"></span></div>
                  <div><span>${fa(c.done)} از ${fa(c.total)} ماموریت</span><b>${fa(c.pct)}٪</b></div>
                </div>
                <div class="tm-subj-links">
                  <a class="tm-subj-link" href="#library/${encodeURIComponent(c.sub)}">منابع درس ${icon('chevron-left',14)}</a>
                  <a class="tm-subj-link fc" href="#flashcards/${encodeURIComponent(c.sub)}">فلش‌کارت ${icon('chevron-left',14)}</a>
                </div>
              </article>`
            }).join('')}
          </div>
        </section>
      `
    }else{
      const currentWeek=Math.min(19,Math.floor(a.today/7)+1)
      bodyHtml=`
        <section class="tm-section">
          <div class="tm-sec-head">
            <div>
              <h2>نقشهٔ کامل ۱۲۹ روزه تا کنکور ۱۶ اردیبهشت ۱۴۰۶</h2>
              <span class="muted">الان در هفتهٔ ${fa(currentWeek)} هستی · ${fa(a.totalActive)} ماموریت (${fa(a.totalHours)} ساعت کل) بدون حتی یک روز خالی</span>
            </div>
          </div>
          <div class="tm-phases">
            ${PHASES.map(ph=>{
              const phTasks=a.tasks.filter(t=>!t.custom&&t.week>=ph.weeks[0]&&t.week<=ph.weeks[1]&&!p.skipped[t.id])
              const phDone=phTasks.filter(t=>p.done[t.id]).length
              const phPct=weightedPct(p,phTasks)
              const open=currentWeek>=ph.weeks[0]&&currentWeek<=ph.weeks[1]
              return `<details class="tm-phase panel" ${open?'open':''}>
                <summary>
                  <div>
                    <span class="tm-phase-range">${ph.range}</span>
                    <h3>${ph.title}</h3>
                    <p>${ph.desc}</p>
                  </div>
                  <div class="tm-phase-stat">
                    <strong>${fa(phPct)}٪</strong>
                    <span>${fa(phDone)} / ${fa(phTasks.length)}</span>
                  </div>
                </summary>
                <div class="tm-list">${phTasks.map(t=>taskCard(t,t.day<a.today&&!p.done[t.id])).join('')}</div>
              </details>`
            }).join('')}
          </div>
        </section>
      `
    }

    host.innerHTML=`
      <div class="tm-head">
        <div>
          <h1>تسک‌مستر هوشمند کنکور ۱۴۰۶</h1>
          <p class="muted">۱۲۹ روز برنامه‌ریزی دقیق (${fa(a.totalHours)} ساعت کل · روزی ۲ تا ۲.۵ ساعت) تا شب کنکور ۱۶ اردیبهشت</p>
        </div>
        <div class="tm-head-actions">
          <button type="button" class="btn" id="btnAddTask">${icon('plus',17)} تسک شخصی</button>
          <button type="button" class="btn outline" id="btnPlanCfg" title="تنظیمات تاریخ شروع و ساعت مطالعه">${icon('settings-2',17)} تنظیمات</button>
        </div>
      </div>

      <section class="tm-coach ${a.coach.tone}">
        <div class="tm-coach-main">
          <span class="tm-coach-badge">${icon(a.coach.tone==='warn'?'circle-alert':a.coach.tone==='great'?'trophy':'sparkles',15)} ${a.coach.badge}</span>
          <h2>${a.coach.title}</h2>
          <p>${a.coach.body}</p>
        </div>
        <div class="tm-coach-metrics">
          <div class="tm-metric">
            <strong>${fa(a.todayMinsDone)} / ${fa(a.todayMinsTotal)} <small>دقیقه</small></strong>
            <span>مطالعهٔ امروز (${fa(a.todayPct)}٪)</span>
          </div>
          <div class="tm-metric">
            <strong>${fa(a.p1Pct)}٪</strong>
            <span>ایمنی ضریب ۴ امروز</span>
          </div>
          <div class="tm-metric">
            <strong>${fa(a.overallPct)}٪</strong>
            <span>پیشرفت کل (${fa(a.doneHours)} از ${fa(a.totalHours)} ساعت)</span>
          </div>
          <div class="tm-metric">
            <strong>${fa(a.leftDays)} <small>روز</small></strong>
            <span>تا کنکور · ریتم لازم ${fa(a.neededMinsPerDay)} د/روز</span>
          </div>
        </div>
        <div class="tm-today-bar">
          <div class="bar"><span style="width:${a.todayPct}%"></span></div>
          <span>پیشرفت امروز: ${fa(a.todayPct)}٪${a.streak?` · 🔥 روند ${fa(a.streak)} روزه`:''}</span>
        </div>
      </section>

      <div class="tm-controls">
        <div class="chips" role="tablist">
          <button type="button" class="chip ${activeView==='today'?'on':''}" data-view="today">${icon('target',15)} امروز و عقب‌افتاده‌ها</button>
          <button type="button" class="chip ${activeView==='subjects'?'on':''}" data-view="subjects">${icon('layout-grid',15)} نقشهٔ ۱۶ درس</button>
          <button type="button" class="chip ${activeView==='roadmap'?'on':''}" data-view="roadmap">${icon('calendar-days',15)} برنامهٔ کامل ۱۹ هفته</button>
        </div>
        <div class="tm-track-switch" aria-label="تمرکز رشته">
          <button type="button" data-track="both" aria-pressed="${p.track==='both'}">هر دو (۱۲۷۷+۱۲۷۶)</button>
          <button type="button" data-track="ce" aria-pressed="${p.track==='ce'}">کامپیوتر ۱۲۷۷</button>
          <button type="button" data-track="it" aria-pressed="${p.track==='it'}">فناوری اطلاعات ۱۲۷۶</button>
        </div>
      </div>

      ${bodyHtml}
    `

    $('#btnAddTask',host).onclick=()=>openAddTaskModal(a.today)
    $('#btnPlanCfg',host).onclick=openPlanSettings
    if($('#btnRescue',host))$('#btnRescue',host).onclick=()=>rescueMode(a)
    if($('#btnRealign',host))$('#btnRealign',host).onclick=()=>realignFromToday(a)

    $$('[data-view]',host).forEach(btn=>btn.onclick=()=>{activeView=btn.dataset.view;paint()})
    $$('[data-track]',host).forEach(btn=>btn.onclick=()=>{
      if(p.track===btn.dataset.track)return
      p.track=btn.dataset.track
      p.updated=Date.now()
      save()
      toast(p.track==='it'?'اولویت‌ها برای IT (۱۲۷۶) تنظیم شد: نرم‌افزار و مدیریت حیاتی شدند!':p.track==='ce'?'اولویت‌ها برای کامپیوتر (۱۲۷۷) تنظیم شد!':'اولویت‌ها برای هر دو رشته تنظیم شد.')
      paint()
    })
    $$('[data-prog]',host).forEach(btn=>btn.onclick=()=>{
      const id=btn.dataset.prog
      const val=Number(btn.dataset.val)
      setTaskProgress(id,val,taskIndex.get(id)||{priority:2,minutes:45})
    })
    $$('[data-skip]',host).forEach(btn=>btn.onclick=()=>skipTask(btn.dataset.skip))
    $$('[data-del]',host).forEach(btn=>btn.onclick=()=>deleteCustom(btn.dataset.del))
  }

  paint()
}
