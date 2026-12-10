import type { LocalRide, RidePoint, RideBreak } from '../../../domain/rides/types'
import { calculateRideMetrics } from '../../../domain/rides/metrics'
import { isStructurallyValidRidePoint } from '../../../domain/rides/metrics'
export type Control = { id: string; action: string; at: number }
export type NativeRow = { seq: number; interval: number; fixAt: number; receivedAt: number; writeAt: number; point: Omit<RidePoint, 'timestamp'> }
export type Projection = { session: null | { id:string; state:'ACTIVE'|'PAUSED'|'ENDED'; startedAt:number; endedAt:number|null; interval:number; acceptAfter:number; persistedPoints:number; lastFixAt:number; lastWriteAt:number }; controls:Control[]; points:NativeRow[] }
/** Only derived app data changes. Native rows are never deleted after projection. */
export function projectPage(ride:LocalRide, page:Projection):LocalRide {
  const s=page.session
  if(!s || s.id!==ride.id || !['ACTIVE','PAUSED','ENDED'].includes(s.state))throw Error('Native session identity/state could not be verified.')
  if(ride.recordingEngine!=='kotlin_v1')throw Error('Legacy rides must not be rewritten by the Kotlin engine.')
  if(!Number.isSafeInteger(s.persistedPoints)||s.persistedPoints<0||!Array.isArray(page.points)||!Array.isArray(page.controls))throw Error('Native projection is malformed.')
  let cursor=ride.kotlinCursor??0
  if(cursor!==ride.points.length||cursor>s.persistedPoints)throw Error('Native/application point counts disagree; evidence retained.')
  const points=[...ride.points], breaks:RideBreak[]=[...(ride.recordingBreaks??[])]
  let interval=ride.kotlinInterval??1
  for(const row of page.points){
    if(row.seq!==cursor+1||row.seq>s.persistedPoints||!Number.isSafeInteger(row.interval)||row.interval<interval)throw Error('Native point sequence is incomplete; retry projection.')
    const point:RidePoint={...row.point,timestamp:row.fixAt,sequence:row.seq}
    if(!isStructurallyValidRidePoint(point)||point.timestamp< s.startedAt || (points.length>0&&point.timestamp<=points[points.length-1]!.timestamp))throw Error('Native point order or coordinates are invalid; evidence retained.')
    if(row.interval!==interval&&!breaks.some(b=>b.pointIndex===points.length))breaks.push({pointIndex:points.length,reason:'pause'})
    points.push(point);cursor=row.seq;interval=row.interval
  }
  // Do not close the app projection until every point at this snapshot is copied.
  let next:LocalRide={...ride,kotlinControls:page.controls.map(({action,at})=>({action,at})),points,recordingBreaks:breaks,kotlinCursor:cursor,kotlinInterval:interval,startedAt:new Date(s.startedAt).toISOString()}
  if(cursor===s.persistedPoints){
    let pausedAt:number|null=null,pausedMs=0,active=false
    for(const c of page.controls){
      if(!Number.isFinite(c.at)||c.at<s.startedAt)throw Error('Native control time invalid.')
      if(c.action==='start'||c.action==='resume'){
        if(pausedAt!==null){pausedMs+=Math.max(0,c.at-pausedAt);pausedAt=null}active=true
      }else if(c.action==='pause'&&active){pausedAt=c.at;active=false}
      else if(c.action==='end'){if(pausedAt!==null)pausedMs+=Math.max(0,c.at-pausedAt);pausedAt=null;active=false}
    }
    if(s.state==='PAUSED'&&pausedAt===null)throw Error('Native pause boundary missing.')
    if(s.state==='ENDED'&&!Number.isFinite(s.endedAt))throw Error('Native end time missing.')
    const lifecycle=s.state==='ACTIVE'?'active':s.state==='PAUSED'?'paused':ride.lifecycle==='saved'?'saved':'review'
    if(lifecycle==='paused'&&!breaks.some(b=>b.pointIndex===points.length))breaks.push({pointIndex:points.length,reason:'pause'})
    next={...next,lifecycle,pauseStartedAt:pausedAt===null?null:new Date(pausedAt).toISOString(),accumulatedPausedSec:Math.round(pausedMs/1000),endedAt:s.endedAt===null?null:new Date(s.endedAt).toISOString()}
  }
  return {...next,metrics:calculateRideMetrics(next)}
}
