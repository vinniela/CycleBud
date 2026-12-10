import { NetworkDeadline } from '../network/networkDeadline'
import type { Database } from '../supabase/database.types'
import { supabase } from '../supabase/client'

type RideApiRow = Database['public']['Views']['rides_api']['Row']
type RideCountyCoverageRow = Database['public']['Views']['ride_county_coverage']['Row']

export type RideRemoteVerification = {
  rideId: string
  exists: boolean
  belongsToCurrentUser: boolean
  completed: boolean
  geometryPresent: boolean
  geometryPointCount: number
  countyCoverage: RideCountyCoverageRow[]
  verifiedAt: string
  ride: RideApiRow | null
}

export async function verifySyncedRide(rideId: string, deadline = new NetworkDeadline()): Promise<RideRemoteVerification> {
  const { data: userData, error: userError } = await deadline.run(() => supabase.auth.getUser())
  if (userError) throw userError
  if (!userData.user) throw new Error('You must be signed in to verify a synchronized ride.')

  const { data: rideRows, error: rideError } = await deadline.run(signal => supabase
    .from('rides_api')
    .select('*')
    .eq('id', rideId)
    .limit(1).abortSignal(signal))

  if (rideError) throw rideError
  const ride = rideRows?.[0] ?? null

  const { data: countyRows, error: countyError } = await deadline.run(signal => supabase
    .from('ride_county_coverage')
    .select('*')
    .eq('ride_id', rideId)
    .order('county_code', { ascending: true }).abortSignal(signal))

  if (countyError) throw countyError

  const geometryPointCount = ride?.geometry_point_count ?? 0

  return {
    rideId,
    exists: Boolean(ride),
    belongsToCurrentUser: ride?.user_id === userData.user.id,
    completed: ride?.status === 'completed',
    geometryPresent: Boolean(ride?.geometry_geojson) && geometryPointCount >= 2,
    geometryPointCount,
    countyCoverage: countyRows ?? [],
    verifiedAt: new Date().toISOString(),
    ride
  }
}
