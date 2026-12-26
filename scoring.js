export function groupsFor(exam) {
  const ce=exam.field==='ce'
  const names=ce?['زبان انگلیسی','ریاضیات','تخصصی ۱','تخصصی ۲','تخصصی ۳','تخصصی ۴']:['زبان انگلیسی','دروس مشترک','مدیریت','تخصصی','معماری']
  return exam.ends.map((end,i)=>({
    start:i?exam.ends[i-1]+1:1,end,
    name:exam.names?.[i]||names[i]||('بخش '+(i+1)),
    weight:i===0?1:ce&&i===1?2:4
  }))
}
export function question(exam,n,groups=groupsFor(exam)) {
  let index=0,page=1
  exam.files.forEach((f,i)=>f.starts.forEach((start,j)=>{
    if(start>0&&start<=n){index=i;page=j+1}
  }))
  return {
    year:exam.year,n,page,source:exam.files[index].sha256,part:index,stage:exam.secondAt?Number(n>=exam.secondAt):index,
    printed:exam.secondStarts&&n>=exam.secondStarts?n-exam.secondStarts+1:n,
    group:groups.findIndex(g=>g.start<=n&&g.end>=n),
    key:exam.answers[n-1]||'',positive:!!exam.positive?.includes(n),
    missing:!!exam.missing?.includes(n),unknown:!!exam.unknown?.includes(n)
  }
}
export function grade(item,answer){
  if(item.missing||!item.key)return 'skip'
  if(!answer)return 'blank'
  return item.key.includes(String(answer))?'right':'wrong'
}
export function score(attempt){
  const sections=attempt.groups.map(g=>({...g,right:0,wrong:0,blank:0,skip:0,total:0,points:0,count:0,rate:null}))
  const counts={right:0,wrong:0,blank:0,skip:0}
  attempt.items.forEach((item,i)=>{
    const g=sections[item.group],status=grade(item,attempt.answers[i])
    g.total++
    g[status]++
    counts[status]++
    // A positive-only question contributes only for a correct response.
    if(status==='skip'||(item.positive&&status!=='right'))return
    g.count++
    if(status==='right')g.points++
    if(status==='wrong')g.points-=attempt.penalty
  })
  let sum=0,weight=0
  for(const g of sections)if(g.count){
    g.rate=100*g.points/g.count
    sum+=g.rate*g.weight
    weight+=g.weight
  }
  return {sections:sections.filter(s=>s.total),rate:weight?sum/weight:null,...counts}
}
export function sample(items,count,rng=Math.random){
  const list=items.slice()
  for(let i=0;i<Math.min(count,list.length);i++){
    const j=i+Math.floor(rng()*(list.length-i))
    ;[list[i],list[j]]=[list[j],list[i]]
  }
  return list.slice(0,count)
}
export function parseKey(input,total){
  const tokens=input.trim().split(/[\s,،]+/)
  if(tokens.length!==total||tokens.some(k=>!/^(-|[1234]{1,4}\+?)$/.test(k)))return null
  return {answers:tokens.map(k=>k.replace(/[-+]/g,'')),positive:tokens.flatMap((k,i)=>k.endsWith('+')?[i+1]:[])}
}
