// Password verification and book decryption both happen in this browser.
import {endpoint} from './config.js'

const encoder=new TextEncoder()
let key,readToken,store,cloud,bookFiles=new Map()
export const shelf={unlocked:false,originals:false}

async function object(name){
  const res=await fetch('shelf/'+name,{credentials:'omit',redirect:'error'})
  if(!res.ok)throw Error('دریافت کتابخانه ممکن نشد. دوباره تلاش کن.')
  return new Uint8Array(await res.arrayBuffer())
}
function decrypt(secret,name,bytes){
  return crypto.subtle.decrypt({
    name:'AES-GCM',iv:bytes.slice(0,12),additionalData:encoder.encode('darsyar/v1/'+name)
  },secret,bytes.subarray(12))
}
async function open(secret,bytes){
  const payload=await decrypt(secret,'library.bin',bytes.subarray(16))
  const {books,read}=JSON.parse(new TextDecoder().decode(payload))
  if(!Array.isArray(books)||!/^[a-f0-9]{64}$/.test(read)||
     !books.every(b=>/^[a-f0-9]{64}$/.test(b.id)&&/^[a-f0-9]{32}\.bin$/.test(b.object)))throw Error('نسخهٔ فهرست معتبر نیست.')
  const items=books.map(({object,...book})=>book)
  key=secret
  readToken=read
  bookFiles=new Map(books.map(b=>[b.id,b.object]))
  shelf.unlocked=true
  return items
}
export async function restoreShelf(transact){
  store=transact
  const saved=await store('records','get','shelf-key')
  if(!saved)return []
  try{return await open(saved,await object('library.bin'))}
  catch(e){
    if(e.name==='OperationError')await store('records','delete','shelf-key')
    return []
  }
}
export async function unlockShelf(password,remember){
  const data=await object('library.bin')
  const material=await crypto.subtle.importKey('raw',encoder.encode(password.trim()),'PBKDF2',false,['deriveKey'])
  const secret=await crypto.subtle.deriveKey({name:'PBKDF2',salt:data.slice(0,16),iterations:600000,hash:'SHA-256'},
    material,{name:'AES-GCM',length:256},false,['decrypt'])
  let books
  try{books=await open(secret,data)}
  catch(e){
    if(e.name==='OperationError')throw Error('رمز کتابخانه درست نیست.')
    throw e
  }
  await store('records',remember?'put':'delete','shelf-key',secret)
  return books
}
export async function lockShelf(){
  key=readToken=null
  cloud?.abort()
  bookFiles.clear()
  shelf.unlocked=shelf.originals=false
  await store('records','delete','shelf-key')
}
export const protectedBook=id=>bookFiles.has(id)
export async function readBook(id,onFallback){
  const name=bookFiles.get(id)
  if(!name||!key)throw Error('برای مطالعه، رمز کتابخانه را وارد کن.')
  const current=key
  if(shelf.originals){
    cloud=new AbortController()
    let timer=setTimeout(()=>cloud.abort(),9000)
    try{
      const response=await fetch(endpoint+'/v1/docs/'+id.slice(0,16)+'.pdf',{
        headers:{Authorization:'Bearer '+readToken},credentials:'omit',redirect:'error',cache:'no-store',signal:cloud.signal
      })
      clearTimeout(timer)
      if(!response.ok||!response.headers.get('content-type')?.includes('application/pdf'))throw Error()
      timer=setTimeout(()=>cloud.abort(),120000)
      const blob=await response.blob()
      clearTimeout(timer)
      const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
      const hex=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')
      if(hex!==id||current!==key)throw Error()
      return blob
    }catch{
      if(current!==key)throw Error('کتابخانه قفل شد.')
      onFallback()
    }finally{clearTimeout(timer)}
  }
  const bytes=await decrypt(current,name,await object(name))
  if(current!==key)throw Error('کتابخانه قفل شد.')
  return new Blob([bytes],{type:'application/pdf'})
}
