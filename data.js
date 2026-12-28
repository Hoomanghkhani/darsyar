import {initSync,privateFile,queue,pages,connection,stateRecordKey} from './sync.js'
import {toast} from './ui.js'

const openDB=()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('darsyar-v1',1)
  req.onupgradeneeded=()=>['files','records'].forEach(s=>req.result.createObjectStore(s))
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>resolve(req.result)
})
let db
export function transact(store,op,key,value) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,op==='get'?'readonly':'readwrite')
    const obj=tx.objectStore(store)
    const req=op==='put'?obj.put(value,key):obj[op](key)
    tx.oncomplete=()=>resolve(req.result)
    tx.onabort=()=>reject(tx.error)
  })
}
export const state={reading:{},favorites:[],added:{},history:[],session:null,cards:{},customCards:[],planner:null}
export const catalog={books:[],papers:[],keys:[],positions:{},flashcards:{decks:[],cards:[]}}
export const json=async path=>{
  const response=await fetch(path)
  if(!response.ok)throw Error('فایل داده در دسترس نیست')
  return response.json()
}
// A reload immediately after a click can abort a pending IndexedDB transaction.
// Keep a small synchronous checkpoint until the corresponding write commits.
const checkpoint='darsyar-v1:pending-exam'
export async function init(){
  db=await openDB()
  quality.lite=!!await transact('records','get','lite')
  Object.assign(state,await transact('records','get','state'))
  state.cards=state.cards||{}
  state.customCards=Array.isArray(state.customCards)?state.customCards:[]
  state.planner=state.planner&&typeof state.planner==='object'?state.planner:null
  if(pages){
    const hasAuth=await transact('records','get','user-session')||await transact('records','get','owner-key')
    if(hasAuth){
      const cachedLib=await transact('records','get','library')
      if(cachedLib)Object.assign(catalog,cachedLib)
    }
    try{
      const {papers,keys,positions}=await json('exams/index.json')
      if(!Array.isArray(papers)||!Array.isArray(keys)||!keys.length)throw Error()
      Object.assign(catalog,{papers,keys,positions})
      await transact('records','put','exams',{papers,keys,positions})
    }catch{
      Object.assign(catalog,await transact('records','get','exams'))
    }
  }
  else {
    const [library,keys,positions]=await Promise.all([json('catalog.json'),json('keys.json'),json('positions.json')])
    Object.assign(catalog,library,{keys,positions})
  }
  try{
    const fc=await json('flashcards.json')
    if(Array.isArray(fc?.cards)){
      catalog.flashcards=fc
      await transact('records','put','flashcards',fc)
    }
  }catch{
    const cached=await transact('records','get','flashcards')
    if(Array.isArray(cached?.cards))catalog.flashcards=cached
  }
  await initSync(state,catalog,transact)
  try {
    const pending=JSON.parse(localStorage.getItem(checkpoint))
    if(pending){
      state.session=pending.session
      if(pending.finished&&!state.history.some(s=>s.id===pending.finished.id))state.history.unshift(pending.finished)
      await save(pending.finished)
    }
  } catch { /* IndexedDB is still available if localStorage is disabled. */ }
}
export function save(finished){
  let marker
  if(state.session||finished){
    try {
      marker=JSON.stringify({session:state.session,finished})
      localStorage.setItem(checkpoint,marker)
    } catch { marker=null }
  }
  return transact('records','put',stateRecordKey(),state).then(()=>{
    if(!state.session)queue()
    try {
      if(marker&&localStorage.getItem(checkpoint)===marker)localStorage.removeItem(checkpoint)
    } catch { /* Local storage may be disabled. */ }
  }).catch(()=>{
    toast('ذخیره انجام نشد. فضای آزاد مرورگر را بررسی کنید.')
  })
}
export const sha=async file=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')
const recent=new Map()
const OFFLINE_INDEX_KEY='offline-book-cache'
const OFFLINE_MAX_BYTES=95*1024*1024
const OFFLINE_MAX_ITEMS=8

async function readOfflineBook(target){
  try{return await transact('files','get','cache:'+target)||null}
  catch{return null}
}

async function storeOfflineBook(target,blob){
  if(!blob||blob.size>45*1024*1024)return
  try{
    let idx=await transact('records','get',OFFLINE_INDEX_KEY)
    if(!Array.isArray(idx))idx=[]
    idx=idx.filter(x=>x.key!==target)
    idx.push({key:target,size:blob.size})
    while(idx.length>OFFLINE_MAX_ITEMS||(idx.length>1&&idx.reduce((s,x)=>s+x.size,0)>OFFLINE_MAX_BYTES)){
      const oldest=idx.shift()
      await transact('files','delete','cache:'+oldest.key).catch(()=>{})
    }
    await transact('files','put','cache:'+target,blob)
    await transact('records','put',OFFLINE_INDEX_KEY,idx)
  }catch{ /* Storage quota full — degrade gracefully */ }
}

async function clearOfflineBooks(){
  try{
    const idx=await transact('records','get',OFFLINE_INDEX_KEY)
    if(Array.isArray(idx)){
      for(const x of idx)await transact('files','delete','cache:'+x.key).catch(()=>{})
    }
    await transact('records','delete',OFFLINE_INDEX_KEY).catch(()=>{})
  }catch{}
}

export const quality={lite:false}
export async function setLite(value){
  await transact('records','put','lite',value)
  quality.lite=value
  recent.clear()
}
window.addEventListener('connection-change',()=>{
  if(!connection.active){
    recent.clear()
    clearOfflineBooks()
  }
})
export async function getBlob(id,key=false) {
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('شناسهٔ فایل نامعتبر است')
  if(!key && state.added[id]){
    const blob=await transact('files','get',id)
    if(blob) return blob
  }
  const name=(key?'key-':'')+id.slice(0,16)+'.pdf'
  if(pages&&catalog.papers.some(p=>p.sha256===id)){
    const response=await fetch('exams/'+name)
    if(response.ok&&response.headers.get('content-type')?.includes('application/pdf'))return response.blob()
    if(!connection.active)throw Error('دفترچه دریافت نشد. دوباره تلاش کن.')
  }
  if(connection.active){
    const target=(quality.lite?'lite-':'')+name
    if(recent.has(target)){
      const blob=recent.get(target)
      recent.delete(target)
      recent.set(target,blob)
      return blob
    }
    const cached=await readOfflineBook(target)
    if(cached){
      recent.set(target,cached)
      return cached
    }
    const blob=await privateFile(target)
    if(!key&&!quality.lite&&(await sha(blob))!==id)throw Error('محتوای فایل با نسخهٔ اصلی تطابق ندارد.')
    while(recent.size&&[...recent.values()].reduce((sum,f)=>sum+f.size,0)+blob.size>100*1024**2)
      recent.delete(recent.keys().next().value)
    recent.set(target,blob)
    storeOfflineBook(target,blob)
    return blob
  }
  if(pages)throw Error('برای مطالعه ابتدا وارد حساب کاربری شو.')
  const r=await fetch('docs/'+name)
  if(!r.ok||r.headers.get('content-type')?.includes('html'))throw Error('برای باز کردن این فایل، نسخهٔ اصلی را از دستگاه وارد کنید.')
  return r.blob()
}
export function books(){
  const all=new Map(catalog.books.map(b=>[b.id,b]))
  for(const [id,b] of Object.entries(state.added))if(!all.has(id))all.set(id,b)
  return [...all.values()]
}
export const paperTitle=p=>(p.field==='ce'?'کامپیوتر':'فناوری اطلاعات')+' '+p.year+' · '+p.name
export async function addFiles(files,onProgress){
  let n=0
  for(const file of files){
    const ext=file.name.split('.').pop().toLowerCase()
    if(!['pdf','jpg','png','jpeg'].includes(ext))continue
    const id=await sha(file)
    const paper=catalog.papers.find(p=>p.sha256===id)
    const title=paper?paperTitle(paper):file.name.replace(/\.[^.]*$/,'')
    await transact('files','put',id,file)
    state.added[id]={id,title,format:ext==='jpeg'?'jpg':ext,subject:paper?'دفترچهٔ آزمون':file.webkitRelativePath?.split('/').at(-2)||'فایل شخصی',size:file.size,added:Date.now()}
    n++
    onProgress(n)
    if(n%10===0)await save()
  }
  await save()
  return n
}
export async function loadPdf(id,key=false) {
  const [pdf,blob]=await Promise.all([import('./vendor/pdf.mjs'),getBlob(id,key)])
  pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href
  return pdf.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false,wasmUrl:new URL('vendor/wasm/',location.href).href,standardFontDataUrl:new URL('vendor/standard_fonts/',location.href).href}).promise
}
