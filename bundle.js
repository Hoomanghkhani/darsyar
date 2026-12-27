import {inflateSync} from './vendor/fflate.js'

// Support the compact repository archive and the owner’s ZIP of original PDFs.
const MiB=1024**2, maxEntry=64*MiB, maxTotal=2048*MiB
const decoder=new TextDecoder('utf-8',{ignoreBOM:true})
const pdfPath=/^(?:[\w][\w.-]{0,254}\/)?platform\/dist\/docs\/((?:key-)?[a-f0-9]{16}\.pdf)$/
const catalogPath=/^(?:[\w][\w.-]{0,254}\/)?platform\/dist\/(catalog\.json|keys\.json|positions\.json)$/
// Pin the exact private release bytes. Refresh the hashes when publishing new data.
const hashes={
  'catalog.json':'f090dced9f6bcd0a458fd3af83f6363c7bd101fb643d32bada18d69f19d99b54',
  'keys.json':'0d5c68075d0dfe2e211c2afce048f174272adb4509d868b4d91766911825a7a6',
  'positions.json':'4a301ea8c7d4a093127768dc19ad22feb626a970f5dbf98e90437ea829a171a1'
}
const invalid=()=>Error('فایل ZIP ناقص یا نامعتبر است. نسخهٔ اصلی مخزن را دوباره دانلود کنید.')
const limit=()=>Error('حجم یا تعداد فایل‌ها بیش از حد مجاز است.')
const u16=(view,i)=>view.getUint16(i,true)
const u32=(view,i)=>view.getUint32(i,true)
async function read(file,offset,size){
  if(offset<0||offset+size>file.size)throw invalid()
  return new DataView(await file.slice(offset,offset+size).arrayBuffer())
}

// Only inspect the ZIP32 directory. Unrelated repository entries are never inflated.
async function directory(file,select){
  if(file.size>maxTotal)throw limit()
  const len=Math.min(file.size,22+65535)
  const tail=await read(file,file.size-len,len)
  let end=len-22
  while(end>=0&&(u32(tail,end)!==0x06054b50||end+22+u16(tail,end+20)!==len))end--
  if(end<0||u32(tail,end+4)!==0)throw invalid()
  const count=u16(tail,end+10),size=u32(tail,end+12),start=u32(tail,end+16)
  if(count>4096||size>4*MiB)throw limit()
  if(u16(tail,end+8)!==count||start+size!==file.size-len+end)throw invalid()
  const dir=await read(file,start,size)
  const entries=[],seen=new Set()
  let cursor=0,total=0
  for(let i=0;i<count;i++){
    const p=cursor
    if(p+46>size||u32(dir,p)!==0x02014b50)throw invalid()
    const nameSize=u16(dir,p+28)
    cursor+=46+nameSize+u16(dir,p+30)+u16(dir,p+32)
    if(cursor>size)throw invalid()
    const path=decoder.decode(new Uint8Array(dir.buffer,p+46,nameSize))
    const name=select(path)
    if(!name)continue
    const flags=u16(dir,p+8),method=u16(dir,p+10),offset=u32(dir,p+42)
    const packed=u32(dir,p+20),bytes=u32(dir,p+24),crc=u32(dir,p+16)
    if(seen.has(name)||u16(dir,p+34)||flags&~0x080e||![0,8].includes(method))throw invalid()
    if(!packed||!bytes||(method===0&&packed!==bytes))throw invalid()
    total+=bytes
    if(bytes>maxEntry||packed>maxEntry||total>maxTotal)throw limit()
    seen.add(name)
    entries.push({name,path,nameSize,offset,method,flags,packed,bytes,crc})
  }
  if(cursor!==size)throw invalid()
  entries.sort((a,b)=>a.offset-b.offset)
  return {entries,start}
}

const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
  return n
})
function crc32(data){
  let c=-1
  for(let i=0;i<data.length;i++)c=(c>>>8)^crcTable[(c^data[i])&255]
  return (c^ -1)>>>0
}

async function extract(file,entry,end){
  const {path,nameSize,offset,method,flags,packed,bytes,crc}=entry
  const header=await read(file,offset,30+nameSize)
  if(u32(header,0)!==0x04034b50||u16(header,6)!==flags||u16(header,8)!==method||
    u16(header,26)!==nameSize||decoder.decode(new Uint8Array(header.buffer,30))!==path)throw invalid()
  // With a data descriptor (bit 3), the sizes are only in the directory.
  if(!(flags&8)&&(u32(header,14)!==crc||u32(header,18)!==packed||u32(header,22)!==bytes))throw invalid()
  const start=offset+30+nameSize+u16(header,28)
  if(start+packed>end)throw invalid()
  const raw=new Uint8Array((await read(file,start,packed)).buffer)
  let data=raw
  if(method===8){
    // A fixed buffer caps allocations. One extra byte detects oversized output.
    try {data=inflateSync(raw,{out:new Uint8Array(bytes+1)})}
    catch {throw invalid()}
  }
  if(data.length!==bytes||crc32(data)!==crc)throw invalid()
  return data
}

export async function readBundleCatalog(file){
  const {entries,start}=await directory(file,path=>catalogPath.exec(path)?.[1])
  if(!entries.length)return null
  if(!entries.some(e=>e.name==='catalog.json')||!entries.some(e=>e.name==='keys.json'))throw invalid()
  const checked={}
  for(const [i,entry] of entries.entries()){
    if(entry.bytes>MiB||entry.packed>MiB)throw limit()
    const data=await extract(file,entry,entries[i+1]?.offset??start)
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
    const hex=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')
    if(hex!==hashes[entry.name])throw Error('فهرست یا کلیدهای این ZIP با نسخهٔ تأییدشدهٔ برنامه مطابقت ندارند.')
    checked[entry.name]=data
  }
  const catalog=JSON.parse(decoder.decode(checked['catalog.json']))
  const keys=JSON.parse(decoder.decode(checked['keys.json']))
  const positions=checked['positions.json']?JSON.parse(decoder.decode(checked['positions.json'])):{}
  return {...catalog,keys,positions}
}

export async function importBundle(file,catalog,store,onProgress){
  const allowed=new Set(catalog.books.map(b=>b.id.slice(0,16)+'.pdf'))
  for(const paper of catalog.papers){
    const name=paper.sha256.slice(0,16)+'.pdf'
    allowed.add(name)
    allowed.add('key-'+name)
  }
  const {entries,start}=await directory(file,path=>{
    const name=pdfPath.exec(path)?.[1]
    return allowed.has(name)&&name
  })
  if(!entries.length)throw Error('دفترچه یا کتاب شناخته‌شده‌ای در این ZIP پیدا نشد.')
  const originals=file.size>512*MiB
  const digests=new Set([...catalog.books.map(b=>b.id),...catalog.papers.map(p=>p.sha256)])
  let count=0
  for(const entry of entries){
    const data=await extract(file,entry,entries[count+1]?.offset??start)
    if(decoder.decode(data.subarray(0,5))!=='%PDF-')throw invalid()
    if(originals&&!entry.name.startsWith('key-')){
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
      const id=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')
      if(!digests.has(id)||entry.name!==id.slice(0,16)+'.pdf')throw invalid()
    }
    const blob=new Blob([data],{type:'application/pdf'})
    await store(entry.name,blob)
    count++
    onProgress?.(count)
  }
  return count
}
