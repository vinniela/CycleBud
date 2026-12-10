import type { Json } from '../../services/supabase/database.types'
import type { RidePoint } from './types'

export function ridePointsToLineString(points: readonly RidePoint[]): Json {
  if (points.length < 2) {
    throw new Error('A ride needs at least two GPS points before geometry can be uploaded.')
  }

  return {
    type: 'LineString',
    coordinates: points.map(point => [point.longitude, point.latitude])
  }
}
