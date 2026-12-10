/** Isolated arithmetic prototype. Not imported by the app or any ride/sync service. */
export type Interval=readonly [number,number]
export function unionIntervals(input:readonly Interval[]):[number,number][]{
 const sorted=input.map(([a,b])=>{
  if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||a>1||b<0||b>1)throw new Error('Invalid linear reference; withhold derived coverage.')
  return [Math.min(a,b),Math.max(a,b)] as [number,number]
 }).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const output:[number,number][]=[]
 for(const interval of sorted){const last=output.at(-1);if(last&&interval[0]<=last[1])last[1]=Math.max(last[1],interval[1]);else output.push([...interval])}
 return output
}
export type Match={roadId:string;networkVersion:string;algorithmVersion:string;outcome:'confirmed'|'ambiguous'|'unmatched';interval:Interval}
export class PrototypeCoverageLedger {
 private readonly rides=new Map<string,readonly Match[]>()
 constructor(readonly networkVersion:string,readonly algorithmVersion:string){if(!networkVersion||!algorithmVersion)throw new Error('Explicit network and algorithm versions required.')}
 replace(rideId:string,matches:readonly Match[]):void{
  if(!rideId)throw new Error('Ride identity required.')
  for(const m of matches){
   if(m.networkVersion!==this.networkVersion||m.algorithmVersion!==this.algorithmVersion)throw new Error('Version mismatch; previous derived result kept.')
   if(m.outcome==='confirmed'){if(!m.roadId)throw new Error('Road identity required.');unionIntervals([m.interval])}
  }
  this.rides.set(rideId,matches.map(m=>({...m,interval:[...m.interval]})))
 }
 intervals(roadId:string):[number,number][]{return unionIntervals([...this.rides.values()].flat().filter(m=>m.outcome==='confirmed'&&m.roadId===roadId).map(m=>m.interval))}
}
export function coveragePercentage(uniqueMetres:number,denominatorMetres:number|null,validated:boolean):number|null{
 if(!validated||denominatorMetres===null||!Number.isFinite(denominatorMetres)||denominatorMetres<=0||!Number.isFinite(uniqueMetres)||uniqueMetres<0||uniqueMetres>denominatorMetres+0.001)return null
 return Math.min(100,uniqueMetres/denominatorMetres*100)
}
