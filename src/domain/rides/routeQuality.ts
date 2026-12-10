import { distanceBetweenPointsKm } from './metrics'
import { MAP_GAP_MS } from './routeSegments'
import type { LocalRide, RidePoint } from './types'

// This is a review prompt, not a rule for deleting points or changing metrics.
// Cycling can reach high speeds; 120 km/h is a conservative diagnostic threshold,
// not proof of an error or a claim that slower readings are accurate.
export const REVIEW_IMPLIED_SPEED_KMH = 120
export function countHighImpliedSpeedSegments(ride: LocalRide): number {
  const boundaries = new Set((ride.recordingBreaks ?? []).map(b => b.pointIndex))
  let lastTimestamp = 0, previous: RidePoint | null = null, count = 0
  for (const [index, point] of ride.points.entries()) {
    if (!Number.isFinite(point.latitude) || Math.abs(point.latitude) > 85.05112878 ||
        !Number.isFinite(point.longitude) || Math.abs(point.longitude) > 180 ||
        !Number.isFinite(point.timestamp) || point.timestamp <= 0 || point.timestamp <= lastTimestamp) {
      previous = null
      continue
    }
    lastTimestamp = point.timestamp
    const elapsedMs = previous ? point.timestamp - previous.timestamp : 0
    if (previous && !boundaries.has(index) && elapsedMs <= MAP_GAP_MS) {
      const impliedKmh = distanceBetweenPointsKm(previous, point) * 3600000 / elapsedMs
      if (Number.isFinite(impliedKmh) && impliedKmh > REVIEW_IMPLIED_SPEED_KMH) count++
    }
    previous = point
  }
  return count
}
