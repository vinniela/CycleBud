import type { RecordingDiagnostics } from './recordingDiagnostics'
export type RideLifecycleState =
  | 'ready'
  | 'active'
  | 'paused'
  | 'ending'
  | 'review'
  | 'saved'

export type RideSyncState = 'local' | 'pending' | 'syncing' | 'synced' | 'failed'

export type RidePoint = {
  sequence?: number
  latitude: number
  longitude: number
  timestamp: number
  accuracyM?: number | null
  altitudeM?: number | null
  altitudeAccuracyM?: number | null
  speedMps?: number | null
}

export type RideMetrics = {
  distanceKm: number
  durationSec: number
  movingTimeSec: number
  pausedTimeSec: number
  averageSpeedKmh: number
  maxSpeedKmh: number
  elevationGainM: number
  gpsAccuracyAverageM: number | null
}

export type RideBreak = { pointIndex: number; reason: 'pause' | 'restart' }

export type LocalRide = {
  /** UUID used both locally and in public.rides to make sync retry-safe. */
  id: string
  userId: string
  bikeId: string | null
  /** Local name snapshot; later bicycle edits do not rewrite ride history. */
  bikeName?: string | null
  plannedRouteId: string | null
  title: string | null
  visibility: 'private' | 'followers' | 'public'
  lifecycle: RideLifecycleState
  syncState: RideSyncState
  startedAt: string | null
  endedAt: string | null
  /** ISO timestamp while actively paused; null at all other times. */
  pauseStartedAt: string | null
  /** Completed pause time. Current open pause is added only when metrics are recalculated. */
  accumulatedPausedSec: number
  /** Boundaries before pointIndex. Undefined means legacy pause history is unknown. */
  recordingBreaks?: RideBreak[]
  recordingBreaksComplete?: boolean
  /** Missing means legacy total; only new rides opt into segmented distance. */
  distanceMethod?: 'segments_v2'
  recordingEngine?: 'kotlin_v1'
  kotlinControls?: { action: string; at: number }[]
  kotlinCursor?: number
  kotlinInterval?: number
  nativeCursor?: number
  bulkRetryPaused?: boolean
  inboxCursor?: number
  recordingDiagnostics?: RecordingDiagnostics
  detailsBackupAt?: string | null
  restoration?: { kind: 'complete' | 'summary'; restoredAt: string; sourcePointCount: number }
  /** Cloud geometry without fabricated timestamps/speeds. [latitude, longitude]. */
  restoredRoute?: { segments: [number, number][][]; legacy: boolean }
  countyCoverage?: { code: string; name: string; distanceKm: number }[]
  countyCoverageAt?: string

  points: RidePoint[]
  metrics: RideMetrics
  lastCheckpointAt: string
  createdAt: string
  updatedAt: string
  syncError: string | null
  syncAttemptCount: number
  lastSyncAttemptAt: string | null
  syncedAt: string | null
}

export const EMPTY_RIDE_METRICS: RideMetrics = {
  distanceKm: 0,
  durationSec: 0,
  movingTimeSec: 0,
  pausedTimeSec: 0,
  averageSpeedKmh: 0,
  maxSpeedKmh: 0,
  elevationGainM: 0,
  gpsAccuracyAverageM: null
}
