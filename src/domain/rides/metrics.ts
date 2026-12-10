import { prepareRoute } from './routeSegments'
import type { LocalRide, RideMetrics, RidePoint } from './types'

const EARTH_RADIUS_KM = 6371.0088

function toRadians(value: number) {
  return (value * Math.PI) / 180
}

export function distanceBetweenPointsKm(a: RidePoint, b: RidePoint): number {
  const dLat = toRadians(b.latitude - a.latitude)
  const dLon = toRadians(b.longitude - a.longitude)
  const lat1 = toRadians(a.latitude)
  const lat2 = toRadians(b.latitude)
  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function isStructurallyValidRidePoint(point: RidePoint): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    point.longitude >= -180 &&
    point.longitude <= 180 &&
    Number.isFinite(point.timestamp) &&
    point.timestamp > 0 &&
    (point.accuracyM == null || (Number.isFinite(point.accuracyM) && point.accuracyM >= 0))
  )
}

function elapsedSeconds(fromIso: string, toIso: string): number {
  return Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 1000))
}

function currentPausedSeconds(ride: LocalRide, atIso: string): number {
  if (!ride.pauseStartedAt) return ride.accumulatedPausedSec
  return ride.accumulatedPausedSec + elapsedSeconds(ride.pauseStartedAt, atIso)
}

/** Derive the clock from timestamps; no GPS or storage writes are needed. */
export function calculateRideTiming(ride: LocalRide, atIso = new Date().toISOString()) {
  const effectiveEnd = ride.endedAt ?? atIso
  const durationSec = ride.startedAt ? elapsedSeconds(ride.startedAt, effectiveEnd) : 0
  const pausedTimeSec = ride.startedAt ? Math.min(durationSec, currentPausedSeconds(ride, effectiveEnd)) : 0
  const movingTimeSec = Math.max(0, durationSec - pausedTimeSec)
  return { durationSec, pausedTimeSec, movingTimeSec }
}

export function calculateRideMetrics(ride: LocalRide, atIso = new Date().toISOString()): RideMetrics {
  let distanceKm = 0
  let maxSpeedKmh = 0
  let accuracyTotal = 0
  let accuracyCount = 0

  for (let index = 0; index < ride.points.length; index += 1) {
    const point = ride.points[index]
    if (!point) continue

    if (point.accuracyM != null && Number.isFinite(point.accuracyM)) {
      accuracyTotal += point.accuracyM
      accuracyCount += 1
    }

    if (point.speedMps != null && Number.isFinite(point.speedMps) && point.speedMps >= 0) {
      maxSpeedKmh = Math.max(maxSpeedKmh, point.speedMps * 3.6)
    }

    const previous = ride.points[index - 1]
    if (previous) distanceKm += distanceBetweenPointsKm(previous, point)
  }

  if (ride.distanceMethod === 'segments_v2') {
    distanceKm = continuousDistanceKm(prepareRoute(ride.points, ride.recordingBreaks).segments)
  }
  const { durationSec, pausedTimeSec, movingTimeSec } = calculateRideTiming(ride, atIso)
  const averageSpeedKmh = movingTimeSec > 0 ? distanceKm / (movingTimeSec / 3600) : 0

  return {
    distanceKm,
    durationSec,
    movingTimeSec,
    pausedTimeSec,
    averageSpeedKmh,
    maxSpeedKmh,
    // Elevation gain needs a device-tested noise/filtering policy. Do not invent precision yet.
    elevationGainM: ride.metrics.elevationGainM,
    gpsAccuracyAverageM: accuracyCount > 0 ? accuracyTotal / accuracyCount : null
  }
}

/** Diagnostic estimate only: never rewrites the legacy synced distance. */
export function continuousDistanceKm(segments: readonly (readonly [number, number][])[]): number {
  let total = 0
  for (const segment of segments) {
    for (let i = 1; i < segment.length; i++) {
      const a = segment[i - 1]!, b = segment[i]!
      total += distanceBetweenPointsKm(
        { latitude: a[0], longitude: a[1], timestamp: 1 },
        { latitude: b[0], longitude: b[1], timestamp: 2 })
    }
  }
  return total
}
