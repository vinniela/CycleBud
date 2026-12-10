import type { LocalRide } from '../../domain/rides/types'
export function fieldWeek(rides:readonly LocalRide[],user:string,now=new Date()){
 const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());start.setDate(start.getDate()-(start.getDay()+6)%7)
 const days=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return {day:d.getDay(),date:d.getDate(),n:0,km:0,missing:0}})
 const seen=new Set<string>();let count=0,km=0,missing=0
 for(const r of rides){const at=new Date(r.startedAt??r.createdAt)
 if(r.userId!==user || r.lifecycle!=='saved'||seen.has(r.id)||!Number.isFinite(+at)||at<start||at>now)continue
 seen.add(r.id);count++;const day=days[(at.getDay()+6)%7]!;day.n++
 if(Number.isFinite(r.metrics.distanceKm)&&r.metrics.distanceKm>=0){km+=r.metrics.distanceKm;day.km+=r.metrics.distanceKm}else{day.missing++;missing++}
 }
 return {days,count,km,missing}
}

// Compare locally saved history only, with the same local weekday and clock cutoff.
export function compareWeeks(rides:readonly LocalRide[],user:string,now=new Date()){
 const cutoff=new Date(now);cutoff.setDate(cutoff.getDate()-7)
 function total(end:Date){
  const period=fieldWeek(rides,user,end)
  const monday=new Date(end);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7)
  const relevant=rides.filter(r=>r.userId===user&&r.lifecycle==='saved'&&new Date(r.startedAt??r.createdAt)>=monday&&new Date(r.startedAt??r.createdAt)<=end)
  if(period.missing||relevant.some(r=>!r.endedAt||!Number.isFinite(Date.parse(r.endedAt))))return null
  return fieldWeek(relevant.filter(r=>Date.parse(r.endedAt!)<=+end),user,end).km
 }
 const a=total(now),b=total(cutoff)
 return a===null||b===null||b<=0?null:Math.round((a-b)*100/b)
}
