import type { LocalRide } from '../../domain/rides/types'
import { recordingDetails } from '../../domain/rides/cloudRide'
import type { Json } from '../supabase/database.types'
import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
import { loadLocalRide, markRecordingBackup } from './localRideStore'
export async function uploadRecordingDetails(ride:LocalRide,deadline=new NetworkDeadline()):Promise<string>{
 const payload=recordingDetails(ride),at=new Date().toISOString()
 const {error}=await deadline.run(signal=>supabase.from('ride_recording_details').upsert({ride_id:ride.id,user_id:ride.userId,version:1,payload:payload as unknown as Json,updated_at:at},{onConflict:'ride_id'}).abortSignal(signal))
 if(error)throw error
 return at
}
export async function backupSavedRideDetails(id:string,userId:string):Promise<void>{
 const deadline=new NetworkDeadline(),{data,error}=await deadline.run(()=>supabase.auth.getUser())
 if(error)throw error
 if(data.user?.id!==userId)throw new Error('Sign in to the correct account before backing up rides.')
 const ride=await loadLocalRide(id)
 if(!ride||ride.userId!==userId||ride.lifecycle!=='saved'||ride.syncState!=='synced')throw new Error('Sync this ride before backing up its recording details.')
 const at=await uploadRecordingDetails(ride,deadline);await markRecordingBackup(id,userId,at)
}
