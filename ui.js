import paths from './vendor/icons.js'
export const $=(selector,el=document)=>el.querySelector(selector)
export const $$=(selector,el=document)=>[...el.querySelectorAll(selector)]
export const esc=value=>String(value??'').replace(/[<>"'&]/g,x=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[x]))
export const fa=n=>String(n).replace(/[0-9]/g,i=>'۰۱۲۳۴۵۶۷۸۹'[i])
export const latin=s=>String(s).replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16)
export const norm=s=>latin(s).toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200cـٔ]/g,'')
export const date=(n=Date.now(),weekday=false)=>new Intl.DateTimeFormat('fa-IR',{day:'numeric',month:'long',year:'numeric',weekday:weekday?'long':undefined}).format(n)
export const fieldName=f=>f==='ce'?'مهندسی کامپیوتر':'فناوری اطلاعات'
export function icon(name,size=20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths['book-open']}</svg>`
}
export const option=(value,label,selected)=>`<option value="${esc(value)}" ${selected?'selected':''}>${esc(label)}</option>`
export const ib=(name,label,attrs='')=>`<button type="button" class="iconbtn" title="${esc(label)}" aria-label="${esc(label)}" ${attrs}>${icon(name)}</button>`
let timeout
export function toast(text) {
  const box=$('#toast')
  box.textContent=text
  box.classList.add('visible')
  clearTimeout(timeout)
  timeout=setTimeout(()=>box.classList.remove('visible'),3500)
}
export function modal(title,content) {
  const d=$('#dialog')
  if(d.open) d.close()
  d.innerHTML=`<div class="section"><h2 id="modalHeading">${esc(title)}</h2>${ib('x','بستن','data-close')}</div>`+content
  d.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>d.close())
  d.showModal()
  return d
}
export function confirmBox(title,body,label,action,danger=false) {
  const d=modal(title,`<p>${esc(body)}</p><div class="actions"><button id="yes" class="btn ${danger?'danger':''}">${esc(label)}</button><button class="btn light" data-close>انصراف</button></div>`)
  $('#yes',d).onclick=()=>{d.close(); action()}
}
export const go=hash=>{if(location.hash==='#'+hash)window.dispatchEvent(new Event('hashchange'));else location.hash=hash}
export function download(name,data,type='application/json') {
  const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),4000)
}
