import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
export async function getRideCounties(rideId:string,userId:string){
 const {data,error}=await new NetworkDeadline().run(signal=>supabase.from('ride_county_coverage').select('county_code,county_name,ride_km_in_county').eq('ride_id',rideId).eq('user_id',userId).order('county_code').abortSignal(signal))
 if(error)throw error
 return (data??[]).filter(r=>r.county_code&&r.ride_km_in_county!=null&&Number.isFinite(r.ride_km_in_county)&&r.ride_km_in_county>0).map(r=>({code:r.county_code!,name:r.county_name??r.county_code!,distanceKm:r.ride_km_in_county!}))
}
