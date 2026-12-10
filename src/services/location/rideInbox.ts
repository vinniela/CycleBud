// Local write-ahead inbox. The recording command queue owns this module.
// A batch and its commit cursor are saved with the ride before the inbox is cleared.
import { isStructurallyValidRidePoint } from '../../domain/rides/metrics'
import Storage from '@react-native-async-storage/async-storage'
import { loadLocalRide, saveLocalRide } from '../rides/localRideStore'
import { appendRidePointsInMemory } from '../rides/rideController'
import { addDelivery, newestTimestamp } from '../../domain/rides/recordingDiagnostics'
import type { RidePoint } from '../../domain/rides/types'
export type Owner = { rideId: string; userId: string; acceptAfter: number }
type Batch = { seq:number; receivedAt:number; state:string; invalid:number; points:RidePoint[] }
type Inbox = { owner:Owner; rows:Batch[] }
const key = (id:string) => '@cyclebud/recording/inbox/'+id+'/v1'
async function load(owner:Owner):Promise<Inbox> {
  const raw=await Storage.getItem(key(owner.rideId))
  if(raw===null)return {owner,rows:[]}
  const inbox=JSON.parse(raw) as Inbox
  if(inbox.owner?.rideId!==owner.rideId || inbox.owner.userId!==owner.userId || inbox.owner.acceptAfter!==owner.acceptAfter || !Array.isArray(inbox.rows))throw Error('Unresolved recording inbox. Original data retained.')
  return inbox
}
export async function stage(owner:Owner, cursor:number, points:RidePoint[], receivedAt:number,state:string) {
  const inbox=await load(owner)
  const seq=Math.max(cursor,inbox.rows.at(-1)?.seq??0)+1
  const valid=points.filter(isStructurallyValidRidePoint)
  inbox.rows.push({seq,receivedAt,state,points:valid,invalid:points.length-valid.length})
  await Storage.setItem(key(owner.rideId),JSON.stringify(inbox))
  return seq
}
export async function drain(owner:Owner) {
  const inbox=await load(owner)
  if(!inbox.rows.length)return null
  let ride=await loadLocalRide(owner.rideId)
  if(!ride || ride.userId!==owner.userId || ride.lifecycle!=='active')throw Error('Ride is not active; pending locations retained.')
  let last=null
  for(const batch of inbox.rows){
    const cursor=ride.inboxCursor??0
    if(batch.seq<=cursor)continue
    if(batch.seq!==cursor+1)throw Error('Recording inbox sequence gap; pending locations retained.')
    const result=appendRidePointsInMemory(ride,batch.points,owner.acceptAfter)
    const newest=newestTimestamp(batch.points)
    const diagnostics=addDelivery(ride.recordingDiagnostics,{receivedAt:batch.receivedAt,appState:batch.state,delivered:batch.points.length+batch.invalid,accepted:result.accepted,beforeSession:result.beforeSession,invalid:result.invalid+batch.invalid,duplicate:result.duplicate,outOfOrder:result.outOfOrder,duplicateOrOlder:result.duplicateOrOlder,newestFixAt:newest,newestFixDelayMs:newest===null?null:Math.max(0,batch.receivedAt-newest)})
    ride=await saveLocalRide({...result.ride,inboxCursor:batch.seq,recordingDiagnostics:diagnostics})
    last={ride,accepted:result.accepted}
  }
  await Storage.removeItem(key(owner.rideId))
  return last
}
