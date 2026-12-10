import { calculateRideMetrics, isStructurallyValidRidePoint } from '../../domain/rides/metrics'
import { transitionRide } from '../../domain/rides/stateMachine'
import { transitionRideSync } from '../../domain/rides/syncStateMachine'
import type { LocalRide, RidePoint } from '../../domain/rides/types'
import { saveLocalRide } from './localRideStore'

function nowIso() {
  return new Date().toISOString()
}

function secondsBetween(fromIso: string, toIso: string): number {
  return Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 1000))
}

export function appendRidePointsInMemory(ride: LocalRide, incoming: readonly RidePoint[], acceptAfter = 0) {
  const rejected = { beforeSession: 0, invalid: 0, duplicateOrOlder: 0, duplicate:0, outOfOrder:0 }
  if (ride.lifecycle !== 'active') return { ride, accepted: 0, ...rejected }
  const accepted: RidePoint[] = []
  let lastTimestamp = ride.points.at(-1)?.timestamp ?? 0
  const valid = incoming.filter(point => {
    if (isStructurallyValidRidePoint(point)) return true
    rejected.invalid++
    return false
  })
  for (const point of valid.sort((a, b) => a.timestamp - b.timestamp)) {
    if (point.timestamp < acceptAfter) { rejected.beforeSession++; continue }
    if (point.timestamp <= lastTimestamp) {
      rejected.duplicateOrOlder++
      let lo=0,hi=ride.points.length-1,duplicate=point.timestamp===lastTimestamp
      while(!duplicate && lo<=hi){
        const mid=lo+Math.floor((hi-lo)/2), ts=ride.points[mid]!.timestamp
        if(ts===point.timestamp)duplicate=true
        else if(ts<point.timestamp)lo=mid+1
        else hi=mid-1
      }
      if(duplicate)rejected.duplicate++;else rejected.outOfOrder++
      continue
    }
    accepted.push({ ...point, sequence: ride.points.length + accepted.length + 1 })
    lastTimestamp = point.timestamp
  }
  if (!accepted.length) return { ride, accepted: 0, ...rejected }
  const next: LocalRide = { ...ride, points: [...ride.points, ...accepted], updatedAt: nowIso() }
  // One history scan per delivered batch, rather than per point in that batch.
  return { ride: { ...next, metrics: calculateRideMetrics(next) }, accepted: accepted.length, ...rejected }
}

export function appendRidePointInMemory(ride: LocalRide, point: RidePoint): LocalRide {
  return appendRidePointsInMemory(ride, [point]).ride
}

export async function startRide(ride: LocalRide): Promise<LocalRide> {
  const now = nowIso()
  const next: LocalRide = {
    ...ride,
    lifecycle: transitionRide(ride.lifecycle, 'active'),
    startedAt: ride.startedAt ?? now,
    endedAt: null,
    pauseStartedAt: null,
    updatedAt: now
  }
  return saveLocalRide({ ...next, metrics: calculateRideMetrics(next, now) })
}

export async function pauseRide(ride: LocalRide): Promise<LocalRide> {
  const now = nowIso()
  const next: LocalRide = {
    ...ride,
    lifecycle: transitionRide(ride.lifecycle, 'paused'),
    pauseStartedAt: now,
    recordingBreaks: [...(ride.recordingBreaks ?? []), { pointIndex: ride.points.length, reason: 'pause' }]
  }
  return saveLocalRide({ ...next, metrics: calculateRideMetrics(next, now) })
}

export async function resumeRide(ride: LocalRide): Promise<LocalRide> {
  const now = nowIso()
  const accumulatedPausedSec = ride.pauseStartedAt
    ? ride.accumulatedPausedSec + secondsBetween(ride.pauseStartedAt, now)
    : ride.accumulatedPausedSec
  const next: LocalRide = {
    ...ride,
    lifecycle: transitionRide(ride.lifecycle, 'active'),
    pauseStartedAt: null,
    accumulatedPausedSec
  }
  return saveLocalRide({ ...next, metrics: calculateRideMetrics(next, now) })
}

export async function beginRideEnding(ride: LocalRide): Promise<LocalRide> {
  const now = nowIso()
  const accumulatedPausedSec = ride.pauseStartedAt
    ? ride.accumulatedPausedSec + secondsBetween(ride.pauseStartedAt, now)
    : ride.accumulatedPausedSec
  const next: LocalRide = {
    ...ride,
    lifecycle: transitionRide(ride.lifecycle, 'ending'),
    pauseStartedAt: null,
    accumulatedPausedSec
  }
  return saveLocalRide({ ...next, metrics: calculateRideMetrics(next, now) })
}

export async function moveRideToReview(ride: LocalRide): Promise<LocalRide> {
  const now = nowIso()
  const next: LocalRide = {
    ...ride,
    lifecycle: transitionRide(ride.lifecycle, 'review'),
    endedAt: ride.endedAt ?? now
  }
  return saveLocalRide({ ...next, metrics: calculateRideMetrics(next, now) })
}

export async function returnRideToActive(ride: LocalRide): Promise<LocalRide> {
  const next: LocalRide = {
    ...ride,
    lifecycle: transitionRide(ride.lifecycle, 'active'),
    endedAt: null
  }
  return saveLocalRide(next)
}

export async function saveRideLocally(ride: LocalRide): Promise<LocalRide> {
  const now = nowIso()
  const next: LocalRide = {
    ...ride,
    lifecycle: transitionRide(ride.lifecycle, 'saved'),
    syncState: transitionRideSync(ride.syncState, 'pending')
  }
  return saveLocalRide({ ...next, metrics: calculateRideMetrics(next, now) })
}
