import { loadLocalRide,discardLocalRide } from './localRideStore'
import { withSyncExcluded } from './rideSync'
import { removeEmptyNativeRide } from '../location/backgroundRideLocation'
import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
export async function removeEmptyRide(userId:string,id:string){return withSyncExcluded(userId,id,async()=>{
 const ride=await loadLocalRide(id)
 if(!ride||ride.userId!==userId)throw Error('Ride unavailable on this account.')
 if(ride.lifecycle!=='saved'||ride.points.length||ride.syncState==='synced'||ride.syncState==='syncing'||ride.syncedAt)throw Error('Only an empty, unsynced saved ride can be removed.')
 if(ride.syncAttemptCount>0){
  const deadline=new NetworkDeadline(12000)
  const auth=await deadline.run(()=>supabase.auth.getUser())
  if(auth.error||auth.data.user?.id!==userId)throw Error('Sign in to verify this ride has no cloud record.')
  const {data,error}=await deadline.run(signal=>supabase.from('rides').select('id').eq('id',id).eq('user_id',userId).abortSignal(signal).maybeSingle())
  if(error)throw Error('Cloud check failed. This ride was kept; reconnect and retry.')
  if(data)throw Error('A cloud record exists. This cleanup cannot remove it; the local ride was kept.')
 }
 if(ride.recordingEngine==='kotlin_v1')await removeEmptyNativeRide(ride)
 else await discardLocalRide(id)
})}
