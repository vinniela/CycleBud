import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
import { restoreCloudRide } from '../../domain/rides/cloudRide'
import { loadLocalRide, restoreLocalRideIfAbsent, isRideDiscarded, listLocalRides, indexKnownLocalRide } from './localRideStore'
import { backupSavedRideDetails } from './recordingBackup'
export type CloudProgress={done:number;skipped:number;summary:number}
export type CloudJob={cancelled:()=>boolean;progress:(value:CloudProgress)=>void}
export async function restoreMyRides(userId:string,job:CloudJob):Promise<CloudProgress>{
 const counts={done:0,skipped:0,summary:0}, auth=await new NetworkDeadline().run(()=>supabase.auth.getUser())
 if(auth.error)throw auth.error
 if(auth.data.user?.id!==userId)throw new Error('Sign in to this account to restore its rides.')
 let cursor:string|undefined
 while(!job.cancelled()){
  let query=supabase.from('rides_api').select('id').eq('user_id',userId).eq('status','completed').gte('geometry_point_count',2).order('id').limit(50)
  if(cursor)query=query.gt('id',cursor)
  const page=await new NetworkDeadline().run(signal=>query.abortSignal(signal))
  if(page.error)throw page.error
  if(!page.data?.length)break
  for(const item of page.data){
   if(job.cancelled())return counts
   if(!item.id)continue
   cursor=item.id
   const existing=await loadLocalRide(item.id)
   if(existing||await isRideDiscarded(item.id)){
    if(existing?.userId===userId)await indexKnownLocalRide(item.id,userId)
    counts.skipped++;job.progress({...counts});continue
   }
   const deadline=new NetworkDeadline()
   const row=await deadline.run(signal=>supabase.from('rides_api').select('*').eq('id',item.id!).eq('user_id',userId).abortSignal(signal).single())
   if(row.error)throw row.error
   const detail=await deadline.run(signal=>supabase.from('ride_recording_details').select('payload').eq('ride_id',item.id!).eq('user_id',userId).abortSignal(signal).maybeSingle())
   if(detail.error)throw detail.error
   if(job.cancelled())return counts
   const ride=restoreCloudRide(row.data,detail.data?.payload,userId)
   if(await restoreLocalRideIfAbsent(ride)){counts.done++;if(ride.restoration?.kind==='summary')counts.summary++}else counts.skipped++
   job.progress({...counts})
  }
 }
 return counts
}
export async function backupMyRecordingDetails(userId:string,job:CloudJob):Promise<CloudProgress>{
 const counts={done:0,skipped:0,summary:0}
 const rides=(await listLocalRides()).filter(r=>r.userId===userId&&r.lifecycle==='saved'&&r.syncState==='synced')
 for(const ride of rides){
  if(job.cancelled())break
  if(ride.detailsBackupAt||ride.restoration?.kind==='summary'||ride.points.length<2){counts.skipped++;job.progress({...counts});continue}
  await backupSavedRideDetails(ride.id,userId);counts.done++;job.progress({...counts})
 }
 return counts
}
