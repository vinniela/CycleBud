import type { Database } from '../supabase/database.types'
import { supabase } from '../supabase/client'
import { getPassportSummary } from './passport'

type PassportRow = Database['public']['Views']['county_passport_api']['Row']
type Coverage = Pick<Database['public']['Views']['ride_county_coverage']['Row'], 'ride_id'|'county_code'|'ride_km_in_county'|'user_id'>
type CompletedRide = { id: string | null; user_id: string | null; status: string | null; geometry_point_count: number | null }
export type CountyAnalysis = { code: string; name: string; visited: boolean; distanceKm: number; rideCount: number }

// Aggregate the per-ride ledger, not Passport's qualification totals. Each ride/county
// pair contributes once. Local pending rides are never added to the server totals.
export function aggregateCounties(userId: string, passport: PassportRow[], rides: CompletedRide[], coverage: Coverage[]): CountyAnalysis[] {
  const completed = new Set(rides.filter(r => r.user_id===userId && r.status==='completed' && (r.geometry_point_count??0)>=2).map(r=>r.id))
  const rows = new Map<string, CountyAnalysis>()
  for (const row of passport) if(row.county_code) rows.set(row.county_code, {
    code: row.county_code, name: row.county_name??row.county_code, visited:row.visited===true,distanceKm:0,rideCount:0
  })
  const seen = new Set<string>()
  for(const item of coverage) {
    if(item.user_id!==userId || !item.ride_id || !completed.has(item.ride_id) || !item.county_code)continue
    const county=rows.get(item.county_code), km=item.ride_km_in_county
    if(!county || km==null || !Number.isFinite(km) || km<=0)continue
    const key=JSON.stringify([item.ride_id,item.county_code])
    if(seen.has(key))continue
    seen.add(key);county.distanceKm+=km;county.rideCount++
  }
  return [...rows.values()].sort((a,b)=>b.distanceKm-a.distanceKm || a.name.localeCompare(b.name))
}

export async function getCountyAnalysis(userId: string): Promise<CountyAnalysis[]> {
  const auth = await supabase.auth.getUser()
  if(auth.error)throw auth.error
  if(auth.data.user?.id!==userId)throw new Error('Sign in to this account to load its county totals.')
  const passport = await getPassportSummary()
  const rides: CompletedRide[] = [], coverage: Coverage[] = []
  // Advance by received rows, not a presumed server row limit. Fail rather than
  // silently displaying a partial total if the dataset exceeds this beta limit.
  for(let offset=0;;) {
    const {data,error}=await supabase.from('rides_api').select('id,user_id,status,geometry_point_count').eq('user_id',userId).eq('status','completed').gte('geometry_point_count',2).order('id').range(offset,offset+499)
    if(error)throw error
    if(!data?.length)break
    rides.push(...data);offset+=data.length
    if(offset>100000)throw new Error('County history is too large for this beta. Totals were not displayed.')
  }
  for(let offset=0;;) {
    const {data,error}=await supabase.from('ride_county_coverage').select('ride_id,user_id,county_code,ride_km_in_county').eq('user_id',userId).order('ride_id').order('county_code').range(offset,offset+499)
    if(error)throw error
    if(!data?.length)break
    coverage.push(...data);offset+=data.length
    if(offset>100000)throw new Error('County history is too large for this beta. Totals were not displayed.')
  }
  return aggregateCounties(userId,passport.rows,rides,coverage)
}
