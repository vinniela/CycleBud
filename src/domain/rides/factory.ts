import { createRideId } from './id'
import { EMPTY_RIDE_METRICS, type LocalRide } from './types'

export function createLocalRide(input: {
  userId: string
  bikeId?: string | null
  bikeName?: string | null
  plannedRouteId?: string | null
  title?: string | null
  visibility?: LocalRide['visibility']
}): LocalRide {
  const now = new Date().toISOString()
  return {
    id: createRideId(),
    userId: input.userId,
    bikeId: input.bikeId ?? null,
    bikeName: input.bikeName ?? null,
    plannedRouteId: input.plannedRouteId ?? null,
    title: input.title ?? null,
    visibility: input.visibility ?? 'private',
    lifecycle: 'ready',
    syncState: 'local',
    startedAt: null,
    endedAt: null,
    pauseStartedAt: null,
    accumulatedPausedSec: 0,
    recordingBreaks: [],
    recordingBreaksComplete: true,
    distanceMethod: 'segments_v2',
    points: [],
    metrics: { ...EMPTY_RIDE_METRICS },
    lastCheckpointAt: now,
    createdAt: now,
    updatedAt: now,
    syncError: null,
    syncAttemptCount: 0,
    lastSyncAttemptAt: null,
    syncedAt: null
  }
}
