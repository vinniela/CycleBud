import type { Database } from '../../services/supabase/database.types'
import type { LocalRide, RidePoint, RideBreak } from './types'
import { isStructurallyValidRidePoint } from './metrics'
export type CloudRide=Database['public']['Views']['rides_api']['Row']
export type RecordingDetails={schema:1;rideId:string;userId:string;points:RidePoint[];breaks:RideBreak[];breaksComplete:boolean;bikeName:string|null}
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const optionalNumber=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null
export function readRecordingDetails(value:unknown,rideId:string,userId:string):RecordingDetails|null {
 if(!object(value)||value.schema!==1||value.rideId!==rideId||value.userId!==userId||!Array.isArray(value.points)||value.points.length<2||value.points.length>100000||!Array.isArray(value.breaks))return null
 const points:RidePoint[]=[];let previous=0
 for(const p of value.points){
  if(!object(p)||!isStructurallyValidRidePoint(p as RidePoint)||Number(p.timestamp)<=previous)return null
  previous=Number(p.timestamp)
  points.push({latitude:Number(p.latitude),longitude:Number(p.longitude),timestamp:previous,accuracyM:optionalNumber(p.accuracyM),speedMps:optionalNumber(p.speedMps),altitudeM:optionalNumber(p.altitudeM),altitudeAccuracyM:optionalNumber(p.altitudeAccuracyM)})
 }
 const breaks:RideBreak[]=[]
 for(const b of value.breaks){if(!object(b)||!Number.isInteger(b.pointIndex)||Number(b.pointIndex)<0||Number(b.pointIndex)>points.length||!['pause','restart'].includes(String(b.reason)))return null;breaks.push({pointIndex:Number(b.pointIndex),reason:b.reason as RideBreak['reason']})}
 return {schema:1,rideId,userId,points,breaks,breaksComplete:value.breaksComplete===true,bikeName:typeof value.bikeName==='string'?value.bikeName.slice(0,80):null}
}
export function recordingDetails(ride:LocalRide):RecordingDetails {
 if(ride.restoration?.kind==='summary')throw new Error('This restored ride has no original recording details to back up.')
 const value=readRecordingDetails({schema:1,rideId:ride.id,userId:ride.userId,points:ride.points,breaks:ride.recordingBreaks??[],breaksComplete:ride.recordingBreaksComplete===true,bikeName:ride.bikeName??null},ride.id,ride.userId)
 if(!value)throw new Error('Recording details are invalid or have fewer than two points. The local ride was kept.')
 return value
}
export function geometrySegments(value:unknown):[number,number][][] {
 if(!object(value)||!Array.isArray(value.coordinates))return []
 const lines=value.type==='LineString'?[value.coordinates]:value.type==='MultiLineString'?value.coordinates:[]
 const result:[number,number][][]=[]
 for(const line of lines){if(!Array.isArray(line))continue;let segment:[number,number][]=[]
  const flush=()=>{if(segment.length)result.push(segment);segment=[]}
  for(const c of line){if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||Math.abs(c[0])>180||Math.abs(c[1])>85.05112878){flush();continue}segment.push([c[1],c[0]])}flush()
 }return result
}
const date=(v:string|null)=>v!==null&&Number.isFinite(Date.parse(v))?v:null
const metric=(v:number|null)=>v!==null&&Number.isFinite(v)&&v>=0?v:null
export function restoreCloudRide(row:CloudRide,payload:unknown,userId:string):LocalRide {
 if(!row.id||row.user_id!==userId||row.status!=='completed'||(row.geometry_point_count??0)<2)throw new Error('Cloud ride is incomplete or belongs to another account.')
 const distance=metric(row.distance_km),duration=metric(row.duration_sec),paused=metric(row.paused_time_sec),created=date(row.created_at),started=date(row.started_at),ended=date(row.ended_at)
 if(distance===null||duration===null||paused===null||paused>duration||!created||!started||!ended)throw new Error('Cloud ride has incomplete timing or distance. It was not restored.')
 let details=readRecordingDetails(payload,row.id,userId)
 const raw=object(row.geometry_geojson)?row.geometry_geojson:null
 if(details){const coords=raw?.coordinates;if(!Array.isArray(coords)||coords.length!==details.points.length||details.points.length!==row.geometry_point_count||details.points.some((p,i)=>{const c=coords[i];return !Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||Math.abs(Number(c[0])-p.longitude)>0.0000001||Math.abs(Number(c[1])-p.latitude)>0.0000001}))details=null}
 const segments=geometrySegments(row.measurement_version==='segments_v2'?row.recorded_geometry_geojson:row.geometry_geojson),now=new Date().toISOString()
 return {id:row.id,userId,bikeId:row.bike_id,bikeName:details?.bikeName??null,plannedRouteId:row.planned_route_id,title:row.title,visibility:row.visibility==='public'||row.visibility==='followers'?row.visibility:'private',lifecycle:'saved',syncState:'synced',startedAt:started,endedAt:ended,pauseStartedAt:null,accumulatedPausedSec:paused,createdAt:created,updatedAt:now,lastCheckpointAt:now,syncedAt:null,syncError:null,syncAttemptCount:0,lastSyncAttemptAt:null,
 points:details?.points??[],recordingBreaks:details?.breaks??[],recordingBreaksComplete:details?.breaksComplete??false,distanceMethod:row.measurement_version==='segments_v2'?'segments_v2':undefined,
 metrics:{distanceKm:distance,durationSec:duration,pausedTimeSec:paused,movingTimeSec:duration-paused,averageSpeedKmh:duration>paused?distance*3600/(duration-paused):0,maxSpeedKmh:metric(row.max_speed_kmh)??0,elevationGainM:0,gpsAccuracyAverageM:metric(row.gps_accuracy_avg_m)},
 detailsBackupAt:details?now:null,restoration:{kind:details?'complete':'summary',restoredAt:now,sourcePointCount:row.geometry_point_count??0},restoredRoute:details?undefined:{segments,legacy:row.measurement_version!=='segments_v2'}}
}
