import type { LocalRide } from './types'
import { postRideAnalysis,formatDuration } from './postRideAnalysis'
import { elevationAnalysis } from './elevation'
export type RecapOptions={route:boolean;username?:string}
/** No account identifiers, timestamps or absolute coordinates enter the export renderer. */
export function rideRecap(ride:LocalRide,options:RecapOptions){
 const analysis=postRideAnalysis(ride),elevation=elevationAnalysis(ride)
 const segments:number[][][]=[]
 if(options.route && ride.restoration?.kind!=='summary'){
  const valid=ride.points.filter(p=>Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=85&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180)
  const first=valid[0],last=valid.at(-1)
  if(first&&last){
   const cos=Math.cos(first.latitude*Math.PI/180),xy=(p:typeof first)=>[(p.longitude-first.longitude)*111320*cos,(p.latitude-first.latitude)*111320]
   const finish=xy(last),breaks=new Set((ride.recordingBreaks??[]).map(b=>b.pointIndex))
   const near=(p:number[],c:number[])=>Math.hypot(p[0]!-c[0]!,p[1]!-c[1]!)<=300
   const crosses=(a:number[],b:number[],c:number[])=>{const dx=b[0]!-a[0]!,dy=b[1]!-a[1]!,len=dx*dx+dy*dy;const t=len?Math.max(0,Math.min(1,((c[0]!-a[0]!)*dx+(c[1]!-a[1]!)*dy)/len)):0;return near([a[0]!+t*dx,a[1]!+t*dy],c)}
   let group:number[][]=[],previous:typeof first|null=null
   const flush=()=>{if(group.length>=2)segments.push(group);group=[];previous=null}
   for(const [i,p]of ride.points.entries()){
    const good=Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=85&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180&&Number.isFinite(p.timestamp)&&p.accuracyM!=null&&p.accuracyM>=0&&p.accuracyM<=30
    if(!good){flush();continue}const pos=xy(p)
    if(near(pos,[0,0])||near(pos,finish)){flush();continue}
    if(previous&&(breaks.has(i)||p.timestamp<=previous.timestamp||p.timestamp-previous.timestamp>15000||crosses(xy(previous),pos,[0,0])||crosses(xy(previous),pos,finish)))flush()
    group.push(pos);previous=p
   }flush()
  }
 }
 const all=segments.flat();let normalized:number[][][]=[]
 if(all.length){let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;for(const [x,y]of all){xmin=Math.min(xmin,x!);xmax=Math.max(xmax,x!);ymin=Math.min(ymin,y!);ymax=Math.max(ymax,y!)}const scale=Math.min(850/Math.max(xmax-xmin,1),400/Math.max(ymax-ymin,1)),ox=(850-(xmax-xmin)*scale)/2,oy=(400-(ymax-ymin)*scale)/2;normalized=segments.map(s=>s.map(([x,y])=>[((x!-xmin)*scale+ox)/850,((y!-ymin)*scale+oy)/400]))}
 return {brand:'CYCLE BUD',title:'A journey worth keeping',username:options.username?.match(/^[a-z][a-z0-9_]{2,23}$/)?'@'+options.username:null,
  distance:ride.metrics.distanceKm.toFixed(2)+' km',time:formatDuration(analysis.unpaused),speed:analysis.averageKmh==null?'Unavailable':analysis.averageKmh.toFixed(1)+' km/h',gain:elevation.ascent==null?'Unavailable':elevation.ascent+' m',loss:elevation.descent==null?'Unavailable':elevation.descent+' m',segments:normalized,
  routeNote:options.route?(normalized.length?'Route sketch · endpoints hidden within 300 m':'No shareable route after privacy filtering'):'Metrics only · route not included'}
}
export function recapHtml(data:ReturnType<typeof rideRecap>,id:string){
 const json=JSON.stringify({data,id}).replace(/</g,'\\u003c')
 return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"><style>body{margin:0}canvas{width:100%;height:auto}</style></head><body><canvas id="c" width="1080" height="1350"></canvas><script>
 const {data:d,id}=${json},c=document.getElementById('c'),x=c.getContext('2d');x.fillStyle='#183d29';x.fillRect(0,0,1080,1350);x.fillStyle='#d8efad';x.font='bold 32px sans-serif';x.fillText(d.brand,72,90);x.fillStyle='#fff';x.font='bold 62px sans-serif';x.fillText('Every ride.',72,190);x.fillText('Your story.',72,265);x.font='28px sans-serif';if(d.username)x.fillText(d.username,72,320);
 x.strokeStyle='#d8efad';x.lineWidth=8;x.lineCap='round';x.lineJoin='round';for(const s of d.segments){x.beginPath();s.forEach((p,i)=>{const a=95+p[0]*850,b=780-p[1]*400;i?x.lineTo(a,b):x.moveTo(a,b)});x.stroke()}
 if(!d.segments.length){x.font='bold 112px sans-serif';x.fillText(d.distance,72,620)}x.fillStyle='#d8efad';x.font='22px sans-serif';x.fillText(d.routeNote,72,825);
 const metrics=[['DISTANCE',d.distance],['RECORDING TIME',d.time],['AVERAGE SPEED',d.speed],['EST. GAIN / LOSS',d.gain+' / '+d.loss]];metrics.forEach((m,i)=>{const a=72+(i%2)*490,b=940+Math.floor(i/2)*145;x.fillStyle='#b8d0bf';x.font='22px sans-serif';x.fillText(m[0],a,b);x.fillStyle='#fff';x.font='bold 38px sans-serif';x.fillText(m[1],a,b+56,440)});x.fillStyle='#b8d0bf';x.font='22px sans-serif';x.fillText('Recorded GPS estimates. Gaps are not reconstructed.',72,1290);window.ReactNativeWebView?.postMessage(JSON.stringify({id,png:c.toDataURL('image/png')}));</script></body></html>`
}
