import {endpoint} from './config.js'
import {merge,snapshot} from './merge.js'
import {toast} from './ui.js'

let state,store,library,access='',userSession=null,activeProfileId='default',localProfiles=[],base=snapshot(),timer,running,retry=false,generation=0
let known=new Set()

export const connection={
  active:false,      // true when owner-key is active (private /v1/docs/* access)
  syncActive:false,  // true when cloud sync is active (either owner-key or user account)
  mode:'local',      // 'owner' | 'user' | 'local'
  user:null,         // {id, username, displayName} | null
  profile:null,      // active local profile {id, name} when mode === 'local'
  profiles:[],       // list of local profiles
  status:'محلی',
  last:0
}
export const pages=location.hostname.endsWith('.github.io')||document.documentElement.hasAttribute('data-published')

export const stateRecordKey=()=>userSession?.user?.id
  ? 'state:user:'+userSession.user.id
  : (activeProfileId&&activeProfileId!=='default' ? 'state:local:'+activeProfileId : 'state')

const baseRecordKey=()=>userSession?.user?.id
  ? 'sync-base:user:'+userSession.user.id
  : 'sync-base'

const syncToken=()=>access||userSession?.token||''

const blankState=()=>({reading:{},favorites:[],added:{},history:[],session:null,cards:{},customCards:[]})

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
  for(const k of Object.keys(state))delete state[k]
  Object.assign(state,merged)
}

const update=status=>{
  connection.active=!!access
  connection.syncActive=!!(access||userSession?.token)
  connection.mode=access?'owner':userSession?.token?'user':'local'
  connection.user=userSession?.user||null
  connection.profiles=[...localProfiles]
  connection.profile=localProfiles.find(p=>p.id===activeProfileId)||null
  connection.status=status
  window.dispatchEvent(new Event('connection-change'))
}

async function request(path,options={},token=syncToken()) {
  const headers={...options.headers}
  if(token)headers.Authorization='Bearer '+token
  else if(!path.startsWith('/v1/auth/login')&&!path.startsWith('/v1/auth/register'))
    throw Error('برای همگام‌سازی، وارد حساب کاربری شو یا فایل اتصال را انتخاب کن.')
  const r=await fetch(endpoint+path,{
    ...options,cache:'no-store',credentials:'omit',redirect:'error',
    signal:options.signal||AbortSignal.timeout(path.startsWith('/v1/docs/')?180000:22000),
    headers
  })
  if(!r.ok){
    let code=''
    try{code=(await r.clone().json())?.error||''}catch{}
    const messages={
      401:code==='invalid_credentials'?'نام کاربری یا رمز عبور درست نیست.':'نشست کاربری معتبر نیست. دوباره وارد شو.',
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
  const r=await request('/v1/docs/'+name,{},access)
  if(!r.headers.get('content-type')?.includes('application/pdf'))throw Error('کتاب پیدا نشد.')
  return r.blob()
}

function outbound(){
  // Filenames and annotations on arbitrary user imports stay on this device.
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
    // An open reader keeps references to its own page data and may be drawing.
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
  if(access&&!userSession&&!known.size)return
  if(running){retry=true;return running}
  const version=generation
  running=exchange(version).catch(e=>{
    if(version===generation){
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

export async function connect(file) {
  if(file.size>1024)throw Error('فایل اتصال معتبر نیست.')
  const obj=JSON.parse(await file.text())
  if(obj.version!==1||!/^[a-f0-9]{64}$/.test(obj.access))throw Error('فایل اتصال معتبر نیست.')
  const data=await (await request('/v1/library',{signal:AbortSignal.timeout(22000)},obj.access)).json()
  await saveLibrary(data)
  await store('records','put','owner-key',obj.access)
  userSession=null
  await store('records','delete','user-session')
  const ownerState=await store('records','get','state')
  resetStateInPlace(ownerState)
  const prior=await store('records','get','sync-base')
  base=prior?.data?snapshot(prior.data):snapshot()
  connection.last=prior?.last||0
  generation++
  access=obj.access
  update('متصل')
  window.dispatchEvent(new Event('study-updated'))
  queue(50)
}

export async function disconnect(){
  generation++
  clearTimeout(timer)
  access=''
  await store('records','delete','owner-key')
  update(userSession?'متصل':'محلی')
}

async function activateUserSession(session, migrateCurrent=false){
  const carry=migrateCurrent?snapshot(state):null
  generation++
  clearTimeout(timer)
  userSession=session
  await store('records','put','user-session',session)
  const saved=await store('records','get',stateRecordKey())
  if(saved){
    resetStateInPlace(saved)
  }else if(carry){
    resetStateInPlace({...blankState(),...carry,added:state.added})
    await store('records','put',stateRecordKey(),state)
  }else{
    resetStateInPlace(blankState())
  }
  const prior=await store('records','get',baseRecordKey())
  base=prior?.data?snapshot(prior.data):snapshot()
  connection.last=prior?.last||0
  update('در حال همگام‌سازی')
  window.dispatchEvent(new Event('study-updated'))
  queue(50)
}

export async function registerUser({username,password,displayName='',invite='',migrateCurrent=true}){
  const body={username:username.trim(),password}
  if(displayName.trim())body.displayName=displayName.trim()
  if(invite.trim())body.invite=invite.trim()
  const res=await (await request('/v1/auth/register',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  },'')).json()
  await activateUserSession({token:res.token,user:res.user},migrateCurrent)
  return res.user
}

export async function loginUser({username,password}){
  const res=await (await request('/v1/auth/login',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username:username.trim(),password})
  },'')).json()
  await activateUserSession({token:res.token,user:res.user},false)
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
  await store('records','delete','user-session')
  const local=await store('records','get',stateRecordKey())
  resetStateInPlace(local)
  const prior=await store('records','get','sync-base')
  base=prior?.data?snapshot(prior.data):snapshot()
  connection.last=prior?.last||0
  update(access?'متصل':'محلی')
  window.dispatchEvent(new Event('study-updated'))
}

async function ensureProfiles(){
  const saved=await store('records','get','local-profiles')
  localProfiles=Array.isArray(saved)&&saved.length?saved:[{id:'default',name:'کاربر اصلی'}]
  const current=await store('records','get','active-profile')
  activeProfileId=localProfiles.some(p=>p.id===current)?current:'default'
}

export async function createLocalProfile(name){
  const clean=name.trim()
  if(!clean)throw Error('نام پروفایل را وارد کن.')
  const id='p_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)
  localProfiles.push({id,name:clean})
  await store('records','put','local-profiles',localProfiles)
  await switchLocalProfile(id)
}

export async function switchLocalProfile(id){
  if(userSession)throw Error('ابتدا از حساب ابری خارج شو.')
  if(!localProfiles.some(p=>p.id===id))return
  activeProfileId=id
  await store('records','put','active-profile',id)
  const saved=await store('records','get',stateRecordKey())
  resetStateInPlace(saved)
  update(access?'متصل':'محلی')
  window.dispatchEvent(new Event('study-updated'))
}

export async function deleteLocalProfile(id){
  if(id==='default')throw Error('پروفایل اصلی قابل حذف نیست.')
  localProfiles=localProfiles.filter(p=>p.id!==id)
  await store('records','put','local-profiles',localProfiles)
  await store('records','delete','state:local:'+id)
  if(activeProfileId===id)await switchLocalProfile('default')
  else update(connection.status)
}

export async function initSync(current,catalog,transact){
  state=current
  store=transact
  library=catalog
  indexLibrary()
  await ensureProfiles()
  access=await store('records','get','owner-key')||''
  userSession=await store('records','get','user-session')||null
  if(access&&!known.size){
    try {await saveLibrary(await (await request('/v1/library',{},access)).json())}
    catch {access=''}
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
