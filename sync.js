import {endpoint} from './config.js'
import {merge,snapshot} from './merge.js'
import {toast} from './ui.js'

let state,store,library,access='',base=snapshot(),timer,running,retry=false,generation=0
let known=new Set()
export const connection={active:false,status:'محلی',last:0}
export const pages=location.hostname.endsWith('.github.io')||document.documentElement.hasAttribute('data-published')
const update=status=>{
  connection.active=!!access
  connection.status=status
  window.dispatchEvent(new Event('connection-change'))
}
async function request(path,options={},token=access) {
  if(!token)throw Error('برای استفاده از منابع خصوصی، فایل اتصال را انتخاب کن.')
  const r=await fetch(endpoint+path,{
    ...options,cache:'no-store',credentials:'omit',redirect:'error',signal:options.signal||AbortSignal.timeout(path.startsWith('/v1/docs/')?180000:22000),
    headers:{Authorization:'Bearer '+token,...options.headers}
  })
  if(!r.ok){
    const messages={401:'فایل اتصال معتبر نیست.',403:'آدرس سایت مجاز نیست.',413:'حجم داده از سقف همگام‌سازی بیشتر است. پشتیبان محلی بگیر.',400:'قالب اطلاعات برای همگام‌سازی مناسب نیست.'}
    const e=Error(messages[r.status]||'ارتباط با سرور برقرار نشد.')
    e.status=r.status
    throw e
  }
  return r
}
export async function privateFile(name){
  if(!/^(?:lite-)?(?:key-)?[a-f0-9]{16}\.pdf$/.test(name))throw Error('نام فایل معتبر نیست.')
  const r=await request('/v1/docs/'+name)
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
}
function activeView(){
  return !!document.querySelector('.kr,.session')||location.hash.startsWith('#read/')
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
async function exchange(version){
  update('در حال همگام‌سازی')
  for(let n=0;n<3;n++){
    const remote=await (await request('/v1/state')).json()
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
          body:JSON.stringify({revision:remote.revision,data})})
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
    await store('records','put','state',state)
    await store('records','put','sync-base',{data:base,last:connection.last})
    if(version!==generation)return
    update('همگام شد')
    if(changesHere)window.dispatchEvent(new Event('study-updated'))
    if(conflicts)toast('ویرایش هم‌زمان پیدا شد. یادداشت‌ها را بررسی کن.')
    return
  }
  throw Error('ویرایش هم‌زمان ادامه دارد. دوباره تلاش کن.')
}
export function queue(ms=1500){
  if(!access)return
  clearTimeout(timer)
  timer=setTimeout(()=>sync(),ms)
}
export async function sync(){
  if(!access||!known.size)return
  if(running){retry=true;return running}
  const version=generation
  running=exchange(version).catch(e=>{
    if(version===generation){
      update(e.status===401?'نیاز به اتصال دوباره':e.status===400||e.status===413?e.message:'در انتظار اتصال مجدد')
      if(e.status!==400&&e.status!==413&&e.status!==401)queue(60000)
    }
  }).finally(()=>{
    running=null
    if(retry){retry=false;queue(1200)}
  })
  return running
}
function indexLibrary(){
  known=new Set([...library.books.map(b=>b.id),...library.papers.map(p=>p.sha256)])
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
  generation++
  access=obj.access
  update('متصل')
  queue(50)
}
export async function disconnect(){
  generation++
  clearTimeout(timer)
  access=''
  await store('records','delete','owner-key')
  update('محلی')
}
export async function initSync(current,catalog,transact){
  state=current
  store=transact
  library=catalog
  indexLibrary()
  access=await store('records','get','owner-key')||''
  if(access&&!known.size){
    try {await saveLibrary(await (await request('/v1/library')).json())}
    catch {access=''}
  }
  const prior=await store('records','get','sync-base')
  if(prior){base=prior.data;connection.last=prior.last}
  if(access){update('در انتظار همگام‌سازی');queue(250)}
  window.addEventListener('online',()=>queue(100))
  window.addEventListener('hashchange',()=>queue(800))
  window.addEventListener('focus',()=>queue(700))
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue(500)})
  setInterval(()=>{if(!document.hidden&&!activeView())queue(300)},120000)
}
