import {endpoint} from './config.js'
import {merge,snapshot} from './merge.js'
import {toast} from './ui.js'

let state,store,library,access='',userSession=null,base=snapshot(),timer,running,retry=false,generation=0
let known=new Set()

export const connection={
  active:false,      // true when logged in (user session or owner-key) — enables /v1/docs/* & /v1/state
  syncActive:false,
  mode:'local',      // 'user' | 'owner' | 'local'
  user:null,         // {id, username, displayName} | null
  status:'محلی',
  last:0
}
export const pages=location.hostname.endsWith('.github.io')||document.documentElement.hasAttribute('data-published')

export const stateRecordKey=()=>userSession?.user?.id
  ? 'state:user:'+userSession.user.id
  : 'state'

const baseRecordKey=()=>userSession?.user?.id
  ? 'sync-base:user:'+userSession.user.id
  : 'sync-base'

const syncToken=()=>userSession?.token||access||''

const blankState=()=>({reading:{},favorites:[],added:{},history:[],session:null,cards:{},customCards:[],planner:null})

function resetStateInPlace(next){
  const fresh=blankState()
  const merged={...fresh,...(next||{})}
  merged.reading=merged.reading||{}
  merged.favorites=Array.isArray(merged.favorites)?merged.favorites:[]
  merged.added=merged.added||{}
  merged.history=Array.isArray(merged.history)?merged.history:[]
  merged.session=merged.session||null
  merged.cards=merged.cards||{}
  merged.customCards=Array.isArray(merged.customCards)?merged.customCards:[]
  merged.planner=merged.planner&&typeof merged.planner==='object'?merged.planner:null
  for(const k of Object.keys(state))delete state[k]
  Object.assign(state,merged)
}

const update=status=>{
  const authed=!!(userSession?.token||access)
  connection.active=authed
  connection.syncActive=authed
  connection.mode=userSession?.token?'user':access?'owner':'local'
  connection.user=userSession?.user||null
  connection.status=status
  window.dispatchEvent(new Event('connection-change'))
}

async function request(path,options={},token=syncToken()) {
  const headers={...options.headers}
  if(token)headers.Authorization='Bearer '+token
  else if(!path.startsWith('/v1/auth/login')&&!path.startsWith('/v1/auth/register'))
    throw Error('برای ادامه ابتدا وارد حساب کاربری شو.')
  let r
  try{
    r=await fetch(endpoint+path,{
      ...options,cache:'no-store',credentials:'omit',redirect:'error',
      signal:options.signal||AbortSignal.timeout(path.startsWith('/v1/docs/')?180000:22000),
      headers
    })
  }catch{
    throw Error('ارتباط با سرور برقرار نشد. وضعیت اینترنت را بررسی کن و دوباره تلاش کن.')
  }
  if(!r.ok){
    let code=''
    try{code=(await r.clone().json())?.error||''}catch{}
    const messages={
      401:code==='invalid_credentials'?'نام کاربری یا رمز عبور درست نیست.':'نشست کاربری منقضی شده؛ دوباره وارد شو.',
      403:code==='invite_required'?'کد دعوت معتبر نیست.':'آدرس سایت مجاز نیست.',
      409:code==='username_taken'?'این نام کاربری قبلاً ثبت شده است.':'تضاد نسخه رخ داد.',
      413:'حجم داده از سقف همگام‌سازی بیشتر است. پشتیبان محلی بگیر.',
      400:code==='invalid_input'?'نام کاربری (حداقل ۳ حرف انگلیسی) و رمز عبور (حداقل ۶ کاراکتر) را درست وارد کن.':'قالب اطلاعات برای همگام‌سازی مناسب نیست.'
    }
    const e=Error(messages[r.status]||'ارتباط با سرور برقرار نشد.')
    e.status=r.status
    e.code=code
    throw e
  }
  return r
}

export async function privateFile(name){
  if(!/^(?:lite-)?(?:key-)?[a-f0-9]{16}\.pdf$/.test(name))throw Error('نام فایل معتبر نیست.')
  const r=await request('/v1/docs/'+name,{},syncToken())
  if(!r.headers.get('content-type')?.includes('application/pdf'))throw Error('کتاب پیدا نشد.')
  return r.blob()
}

function outbound(){
  const data=snapshot(state)
  for(const key of Object.keys(data.reading))if(!known.has(key))delete data.reading[key]
  data.favorites=data.favorites.filter(id=>known.has(id))
  return data
}

function apply(data){
  const localBooks=Object.fromEntries(Object.entries(state.reading).filter(([id])=>!known.has(id)))
  const localPins=state.favorites.filter(id=>!known.has(id))
  state.reading={...localBooks,...data.reading}
  state.favorites=[...localPins,...data.favorites]
  state.history=data.history
  state.cards=data.cards?structuredClone(data.cards):{}
  state.customCards=Array.isArray(data.customCards)?structuredClone(data.customCards):[]
  state.planner=data.planner&&typeof data.planner==='object'?structuredClone(data.planner):null
}

function activeView(){
  return !!document.querySelector('.kr,.session')||location.hash.startsWith('#read/')
}

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)

async function exchange(version){
  const token=syncToken()
  if(!token)return
  update('در حال همگام‌سازی')
  for(let n=0;n<3;n++){
    const remote=await (await request('/v1/state',{},token)).json()
    if(version!==generation)return
    const ours=outbound()
    const {data,conflicts}=merge(base,ours,remote.data)
    const changesHere=!equal(data,ours)
    if(changesHere&&activeView()){
      update('پس از بستن صفحهٔ جاری همگام می‌شود')
      return
    }
    if(!equal(data,remote.data)){
      try {
        await request('/v1/state',{method:'PUT',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({revision:remote.revision,data})},token)
      }catch(e){if(e.status===409)continue;throw e}
    }
    if(version!==generation)return
    if(!equal(outbound(),ours)||(changesHere&&activeView())){
      retry=true
      return
    }
    if(changesHere)apply(snapshot(data))
    base=data
    connection.last=Date.now()
    await store('records','put',stateRecordKey(),state)
    await store('records','put',baseRecordKey(),{data:base,last:connection.last})
    if(version!==generation)return
    update('همگام شد')
    if(changesHere)window.dispatchEvent(new Event('study-updated'))
    if(conflicts)toast('ویرایش هم‌زمان پیدا شد. یادداشت‌ها را بررسی کن.')
    return
  }
  throw Error('ویرایش هم‌زمان ادامه دارد. دوباره تلاش کن.')
}

export function queue(ms=1500){
  if(!syncToken())return
  clearTimeout(timer)
  timer=setTimeout(()=>sync(),ms)
}

export async function sync(){
  const token=syncToken()
  if(!token)return
  if(running){retry=true;return running}
  const version=generation
  running=exchange(version).catch(async e=>{
    if(version===generation){
      if(e.status===401&&userSession){
        userSession=null
        await store('records','delete','user-session')
        if(pages){
          await store('records','delete','library')
          library.books=[]
        }
        update('نیاز به ورود دوباره')
        window.dispatchEvent(new Event('study-updated'))
        return
      }
      update(e.status===401?'نیاز به ورود دوباره':e.status===400||e.status===413?e.message:'در انتظار اتصال مجدد')
      if(e.status!==400&&e.status!==413&&e.status!==401)queue(60000)
    }
  }).finally(()=>{
    running=null
    if(retry){retry=false;queue(1200)}
  })
  return running
}

function indexLibrary(){
  known=new Set([...(library.books||[]).map(b=>b.id),...(library.papers||[]).map(p=>p.sha256)])
}

export async function saveLibrary(data){
  if(![data?.books,data?.papers,data?.keys].every(items=>Array.isArray(items)&&items.length))
    throw Error('فهرست کتابخانه کامل نیست.')
  await store('records','put','library',data)
  Object.assign(library,data)
  indexLibrary()
}

async function fetchUserLibrary(token){
  const data=await (await request('/v1/library',{signal:AbortSignal.timeout(22000)},token)).json()
  await saveLibrary(data)
}

async function activateUserSession(session){
  generation++
  clearTimeout(timer)
  // Load full catalog immediately so logged-in user has access to all books with no separate password.
  if(pages||!library.books.length){
    await fetchUserLibrary(session.token)
  }
  userSession=session
  await store('records','put','user-session',session)
  const saved=await store('records','get',stateRecordKey())
  resetStateInPlace(saved||blankState())
  const prior=await store('records','get',baseRecordKey())
  base=prior?.data?snapshot(prior.data):snapshot()
  connection.last=prior?.last||0
  update('در حال همگام‌سازی')
  await sync()
  window.dispatchEvent(new Event('study-updated'))
}

export async function registerUser({username,password,displayName=''}){
  const body={username:username.trim(),password}
  if(displayName.trim())body.displayName=displayName.trim()
  const res=await (await request('/v1/auth/register',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  },'')).json()
  await activateUserSession({token:res.token,user:res.user})
  return res.user
}

export async function loginUser({username,password}){
  const res=await (await request('/v1/auth/login',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username:username.trim(),password})
  },'')).json()
  await activateUserSession({token:res.token,user:res.user})
  return res.user
}

export async function logoutUser(){
  const token=userSession?.token
  generation++
  clearTimeout(timer)
  if(token){
    request('/v1/auth/logout',{method:'POST'},token).catch(()=>{})
  }
  userSession=null
  access=''
  await store('records','delete','user-session')
  await store('records','delete','owner-key')
  if(pages){
    await store('records','delete','library')
    library.books=[]
    indexLibrary()
  }
  resetStateInPlace(blankState())
  base=snapshot()
  connection.last=0
  update('محلی')
  window.dispatchEvent(new Event('study-updated'))
}

export async function initSync(current,catalog,transact){
  state=current
  store=transact
  library=catalog
  indexLibrary()
  access=await store('records','get','owner-key')||''
  userSession=await store('records','get','user-session')||null
  const token=syncToken()
  if(token&&(!library.books.length||!known.size)){
    try {await fetchUserLibrary(token)}
    catch(e){
      if(e.status===401){
        userSession=null
        access=''
        await store('records','delete','user-session')
        await store('records','delete','owner-key')
      }
    }
  }else if(token){
    // Refresh catalog in background so newly published books appear without re-login.
    fetchUserLibrary(token).then(()=>window.dispatchEvent(new Event('study-updated'))).catch(()=>{})
  }
  const activeSaved=await store('records','get',stateRecordKey())
  if(activeSaved)resetStateInPlace(activeSaved)
  else resetStateInPlace(state)
  const prior=await store('records','get',baseRecordKey())
  if(prior){base=snapshot(prior.data);connection.last=prior.last}
  if(syncToken()){update('در انتظار همگام‌سازی');queue(250)}
  else update('محلی')
  window.addEventListener('online',()=>queue(100))
  window.addEventListener('hashchange',()=>queue(800))
  window.addEventListener('focus',()=>queue(700))
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue(500)})
  setInterval(()=>{if(!document.hidden&&!activeView())queue(300)},120000)
}
