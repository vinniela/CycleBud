import type { LocalRide } from '../../domain/rides/types'
import { recordingCoverage } from '../../domain/rides/recordingDiagnostics'
import { readDiagnosticJournal } from '../location/rideDiagnosticJournal'
import { nativeRecordingReport } from '../location/backgroundRideLocation'

type Event={kind?:string;detail?:string;at?:number}
function observation(e:Event): [string,string] | null {
 if(e.kind==='app_entered_background'||e.kind==='app_returned_foreground')return ['app',e.kind]
 if(e.kind==='camera_interaction_started'||e.kind==='camera_interaction_ended')return ['rider camera marker',e.kind]
 if(e.kind==='screen_locked'||e.kind==='screen_unlocked')return ['screen',e.kind]
 if(e.kind==='user_marker'){
  if(e.detail==='camera_test_start'||e.detail==='camera_test_end')return ['rider camera marker',e.detail]
  if(e.detail==='app_background'||e.detail==='app_foreground')return ['app',e.detail]
 }
 if(e.kind==='provider_availability'&&(e.detail==='true'||e.detail==='false'))return ['GPS provider',e.detail==='true'?'available':'unavailable']
 if(e.kind==='service_recreated'||e.kind==='service_destroyed')return ['service event',e.kind]
 return null
}
export async function exportRecordingReport(ride:LocalRide,_error:string|null):Promise<string>{
 const journal=await readDiagnosticJournal(ride.id).catch(()=>null)
 const coverage=ride.restoration?.kind==='summary'?null:recordingCoverage(ride,journal)
 const needed=!!coverage?.missingIntervals.length
 const native=needed&&ride.recordingEngine==='kotlin_v1' ? await nativeRecordingReport(ride).catch(()=>null) as {events?:Event[];truncated?:boolean}|null : null
 const events=[...(Array.isArray(native?.events)?native.events:[]),...(journal?.events??[]),...(journal?.interruptions??[])].flatMap(e=>{
  const obs=e&&observation(e)
  return obs&&typeof e.at==='number'&&Number.isFinite(e.at)?[{at:e.at,type:obs[0],value:obs[1]}]:[]
 }).sort((a,b)=>a.at-b.at)
 const origin=Date.parse(ride.startedAt??'')
 const gaps=coverage?.missingIntervals.map(g=>{
  const prior=new Map<string,string>(),during=new Set<string>()
  for(const e of events){
   if(e.at>g.to)break
   if(e.at<g.from){if(e.type!=='service event')prior.set(e.type,e.value)}
   else during.add(e.type+': '+e.value)
  }
  return {startSeconds:Number.isFinite(origin)?Math.round((g.from-origin)/1000):null,durationSeconds:g.seconds,
   position:g.position,lastObservedBefore:[...prior].map(([k,v])=>k+': '+v),observedDuring:[...during],
   cause:'Unknown'}
 })??null
 return JSON.stringify({reportVersion:5,savedPoints:ride.points.length,gapAssessment:{thresholdSeconds:15,
  classification:!ride.points.length||coverage?.classification!=='timestamped_windows'?'unknown':
  gaps?.length?'observed_intervals_without_fixes':'no_interval_over_threshold_in_observed_windows'},
  activityEvidence:!needed?'not_requested':native?.truncated?'partial':Array.isArray(native?.events)?'available':journal?'partial':'unavailable',
  gaps,note:'Time is relative to ride start. Camera markers are rider-reported. Last observed state may be stale; an observation does not establish why GPS stopped.'},null,2)
}
