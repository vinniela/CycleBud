import type { ChartBreak } from './chartBreaks'
import type { LocalRide, RidePoint } from './types'
export type ElevationSample={seconds:number;metres:number}
const median=(values:number[])=>{const a=values.slice().sort((x,y)=>x-y);return a[Math.floor(a.length/2)]!}
/** Display-only GPS estimate. Never rewrites recorded distance or authoritative metrics. */
export function elevationAnalysis(ride:LocalRide){
 const exclusions: ChartBreak[] = [];let lastSeen=0
 const groups:RidePoint[][]=[];let group:RidePoint[]=[];let previous:RidePoint|null=null,unknownAccuracy=0
 const breaks=new Map((ride.recordingBreaks??[]).map(b=>[b.pointIndex,b.reason])),start=Date.parse(ride.startedAt??ride.createdAt),end=Date.parse(ride.endedAt??ride.updatedAt)
 const flush=()=>{if(group.length>=5)groups.push(group);else if(group.length)exclusions.push({pointIndex:ride.points.indexOf(group[0]!),timestamp:group[0]!.timestamp,reason:'segment_shorter_than_5_samples'});group=[];previous=null}
 for(const [i,p] of ride.points.entries()){
  const stop=(reason:string)=>{exclusions.push({pointIndex:i,timestamp:Number.isFinite(p.timestamp)?p.timestamp:null,reason});flush()}
  if(breaks.has(i))stop(breaks.get(i)!)
  if(!Number.isFinite(p.timestamp)||p.timestamp<start||p.timestamp>end||p.timestamp<=lastSeen){stop('invalid_or_out_of_order_timestamp');continue}
  lastSeen=p.timestamp
  if(!Number.isFinite(p.latitude)||Math.abs(p.latitude)>90||!Number.isFinite(p.longitude)||Math.abs(p.longitude)>180){stop('invalid_coordinates');continue}
  if(p.altitudeM==null||!Number.isFinite(p.altitudeM)||p.altitudeM< -500||p.altitudeM>9000){stop('missing_or_invalid_altitude');continue}
  if(p.accuracyM==null||!Number.isFinite(p.accuracyM)||p.accuracyM<0||p.accuracyM>30){stop('horizontal_accuracy');continue}
  if(p.altitudeAccuracyM!=null&&(!Number.isFinite(p.altitudeAccuracyM)||p.altitudeAccuracyM<0||p.altitudeAccuracyM>20)){stop('vertical_accuracy');continue}
  if(previous&&p.timestamp-previous.timestamp>15000)stop('gap_over_15s')
  if(previous&&Math.abs(p.altitudeM-previous.altitudeM!) / ((p.timestamp-previous.timestamp)/1000)>5){stop('vertical_jump_over_5m_per_s');continue}
  group.push(p);previous=p
 }
 flush()
 const segments:ElevationSample[][]=[];let ascent=0,descent=0,min=Infinity,max=-Infinity,used=0
 for(const points of groups){
  const smoothed=points.map((p,i)=>({seconds:(p.timestamp-start)/1000,metres:median(points.slice(Math.max(0,i-2),i+3).map(p=>p.altitudeM!))}))
  // Accuracy-aware deadband reduces accumulated GPS jitter; conservative, not survey grade.
  const known=points.flatMap(p=>p.altitudeAccuracyM==null?[]:[p.altitudeAccuracyM]);unknownAccuracy+=points.filter(p=>p.altitudeAccuracyM==null).length
  const threshold=Math.max(3,known.length?median(known):5)
  let anchor=smoothed[0]!.metres
  for(const p of smoothed){min=Math.min(min,p.metres);max=Math.max(max,p.metres);const delta=p.metres-anchor;if(Math.abs(delta)>=threshold){if(delta>0)ascent+=delta;else descent-=delta;anchor=p.metres}}
  segments.push(smoothed);used+=points.length
 }
 return {segments,breaks:exclusions,minimumSegmentSamples:5,used,omitted:ride.points.length-used,unknownAccuracy,ascent:used?Math.round(ascent):null,descent:used?Math.round(descent):null,min:used?Math.round(min):null,max:used?Math.round(max):null}
}
