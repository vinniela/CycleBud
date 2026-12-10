import type { LocalRide } from './types'
import defaults from './healthThresholds.json'
export const healthThresholds=defaults
type State='INITIALISING'|'RECORDING_HEALTHY'|'GPS_DELIVERY_DEGRADED'|'GPS_UNAVAILABLE'|'SERVICE_DEGRADED'|'RECOVERING'|'RECORDING_INTERRUPTED'|'RECORDING_STOPPED'
export function recordingHealth(ride:LocalRide, registered:boolean, acceptAfter:number|null, now:number, checks?:{servicesEnabled:boolean|null;permissionGranted:boolean|null;error?:string|null;recovering?:boolean;serviceRunning?:boolean|null}, limits:{warn:number;degrade:number;interrupt:number}=healthThresholds) {
  const result=(state:State, warning:boolean,text:string)=>({state,warning,text})
  if(ride.lifecycle!=='active')return result('RECORDING_STOPPED',false,ride.lifecycle==='paused'?'Paused — GPS recording is stopped.':'No active recording.')
  if(checks?.error)return result('RECORDING_INTERRUPTED',true,'Recorder reported an error. Check the last saved point.')
  if(checks?.permissionGranted===false || checks?.servicesEnabled===false)return result('GPS_UNAVAILABLE',true,'Location is off or permission unavailable. Check Recording Settings.')
  if(checks?.serviceRunning===false)return result('SERVICE_DEGRADED',true,'Native foreground service execution is not observed.')
  if(!registered)return result('SERVICE_DEGRADED',true,'Location registration is missing. Open Cycle Bud to check the recorder.')
  const base=acceptAfter??Date.parse(ride.startedAt??ride.createdAt), last=ride.points.at(-1)
  const fresh=last && last.timestamp>=base
  const age=(now-(fresh?last.timestamp:base))/1000
  if(!Number.isFinite(age)||age<0)return result('GPS_DELIVERY_DEGRADED',true,'GPS time cannot be verified.')
  const seconds=Math.floor(age), description=fresh?'Last saved GPS fix':'Waiting for GPS'
  if(age>=limits.interrupt)return result('RECORDING_INTERRUPTED',true,description+' · '+seconds+'s. Continuity is unconfirmed; do not rely on the route.')
  if(age>=limits.degrade)return result('GPS_DELIVERY_DEGRADED',true,description+' · '+seconds+'s. No recent saved fix.')
  if(age>=limits.warn)return result('GPS_DELIVERY_DEGRADED',true,description+' · '+seconds+'s. Update is late.')
  if(checks?.recovering)return result('RECOVERING',true,'Checking recovery; waiting for a fresh saved GPS point.')
  if(!fresh)return result('INITIALISING',false,'Waiting for GPS from this recording interval.')
  if((last.accuracyM??Infinity)>30)return result('GPS_DELIVERY_DEGRADED',true,'Recent fix, but position accuracy is poor or unknown.')
  return result('RECORDING_HEALTHY',false,'GPS point saved '+seconds+'s ago.')
}
