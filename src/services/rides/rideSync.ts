import { uploadRecordingDetails } from './recordingBackup'
import { NetworkDeadline } from '../network/networkDeadline'
import { calculateRideMetrics } from '../../domain/rides/metrics'
import { verifySyncedRide } from './rideVerification'
import { ridePointsToLineString } from '../../domain/rides/geometry'
import { transitionRideSync } from '../../domain/rides/syncStateMachine'
import type { LocalRide } from '../../domain/rides/types'
import { supabase } from '../supabase/client'
import { listSyncCandidates, saveLocalRide, loadLocalRide } from './localRideStore'

function isDuplicateKey(error: { code?: string | null } | null): boolean {
  return error?.code === '23505'
}

async function assertCurrentUserOwnsRide(ride: LocalRide, deadline: NetworkDeadline): Promise<void> {
  const { data, error } = await deadline.run(() => supabase.auth.getUser())
  if (error) throw error
  if (!data.user) throw new Error('You must be signed in before synchronizing a ride.')
  if (data.user.id !== ride.userId) throw new Error('This local ride belongs to a different user.')
}

async function persistRideRow(ride: LocalRide, deadline: NetworkDeadline): Promise<void> {
  const { error } = await deadline.run(signal => supabase.from('rides').insert({
    id: ride.id,
    user_id: ride.userId,
    bike_id: ride.bikeId,
    planned_route_id: ride.plannedRouteId,
    title: ride.title,
    visibility: ride.visibility,
    status: 'completed',
    started_at: ride.startedAt ?? ride.createdAt,
    ended_at: ride.endedAt,
    distance_km: ride.metrics.distanceKm,
    duration_sec: ride.metrics.durationSec,
    moving_time_sec: ride.metrics.movingTimeSec,
    paused_time_sec: ride.metrics.pausedTimeSec,
    avg_speed_kmh: ride.metrics.averageSpeedKmh,
    max_speed_kmh: ride.metrics.maxSpeedKmh,
    elevation_gain_m: ride.metrics.elevationGainM,
    gps_sample_count: ride.points.length,
    gps_accuracy_avg_m: ride.metrics.gpsAccuracyAverageM
  }).abortSignal(signal))

  if (!error) return
  if (!isDuplicateKey(error)) throw error

  // A constraint conflict alone is not an acknowledgement for this ride.
  // Check immutable association fields before writing geometry or details.
  const { data: row, error: readError } = await deadline.run(signal => supabase
    .from('rides').select('id,user_id,bike_id,status,started_at,ended_at')
    .eq('id', ride.id).eq('user_id', ride.userId).abortSignal(signal).maybeSingle())
  if (readError) throw readError
  const sameInstant = (left: string | null, right: string | null) =>
    left != null && right != null && Date.parse(left) === Date.parse(right)
  if (!row || row.id !== ride.id || row.user_id !== ride.userId ||
      row.bike_id !== (ride.bikeId ?? null) || row.status !== 'completed' ||
      !sameInstant(row.started_at, ride.startedAt ?? ride.createdAt) || !sameInstant(row.ended_at, ride.endedAt)) {
    throw new Error('The online ride does not match this saved ride. No route was uploaded on this attempt. Your ride is still on this phone.')
  }
}

async function persistRideGeometry(ride: LocalRide, deadline: NetworkDeadline): Promise<void> {
  const geometry = ridePointsToLineString(ride.points)
  if (ride.distanceMethod === 'segments_v2') {
    const { error } = await deadline.run(signal => supabase.rpc('set_ride_geometry_v2', {
      p_ride_id: ride.id, p_geojson: geometry,
      p_timestamps: ride.points.map(point => point.timestamp),
      p_break_indices: (ride.recordingBreaks ?? []).map(boundary => boundary.pointIndex),
      p_gps_accuracy_avg_m: ride.metrics.gpsAccuracyAverageM ?? undefined
    }).abortSignal(signal))
    if (error) throw error
    const verification = await verifySyncedRide(ride.id, deadline)
    const countyTotal = verification.countyCoverage.reduce((sum, county) => sum + (county.ride_km_in_county ?? 0), 0)
    const serverTotal = verification.ride?.distance_km
    const outsideCoverage = verification.ride?.unassigned_distance_km
    const roundingToleranceKm = 0.002 + verification.countyCoverage.length * 0.001
    if (!verification.exists || !verification.belongsToCurrentUser || !verification.completed || !verification.geometryPresent ||
        verification.ride?.measurement_version !== 'segments_v2' ||
        verification.geometryPointCount !== ride.points.length ||
        serverTotal == null || !Number.isFinite(serverTotal) || outsideCoverage == null || !Number.isFinite(outsideCoverage) ||
        Math.abs(serverTotal - ride.metrics.distanceKm) > 0.002 ||
        Math.abs(serverTotal - countyTotal - outsideCoverage) > roundingToleranceKm) {
      throw new Error('Distance verification did not match. Ride is saved locally; retry sync or report the mismatch.')
    }
    return
  }
  const { error } = await deadline.run(signal => supabase.rpc('set_ride_geometry', {
    p_ride_id: ride.id,
    p_geojson: geometry,
    p_gps_sample_count: ride.points.length,
    p_gps_accuracy_avg_m: ride.metrics.gpsAccuracyAverageM ?? undefined
  }).abortSignal(signal))
  if (error) throw error
}

const maintenance=new Set<string>()
export async function withSyncExcluded<T>(userId:string,id:string,work:()=>Promise<T>):Promise<T>{
 const key=JSON.stringify([userId,id])
 if(inFlight.has(key)||maintenance.has(key)||getSyncQueueSnapshot(userId).busy)throw Error('Wait until synchronization finishes before removing a ride.')
 maintenance.add(key)
 try{return await work()}finally{maintenance.delete(key)}
}
const inFlight=new Map<string,Promise<LocalRide>>()
export function syncRide(input: LocalRide): Promise<LocalRide> {
  const key=JSON.stringify([input.userId,input.id])
  if(maintenance.has(key))return Promise.reject(new Error('Ride cleanup is in progress.'))
  const existing=inFlight.get(key)
  if(existing)return existing
  const operation=performSync(input).finally(()=>{inFlight.delete(key)})
  inFlight.set(key,operation)
  return operation
}
async function performSync(input: LocalRide): Promise<LocalRide> {
  const stored=await loadLocalRide(input.id)
  if(!stored)throw new Error('The saved ride could not be loaded. Sync was not started.')
  if(stored.userId!==input.userId)throw new Error('This local ride belongs to a different user.')
  input=stored
  const deadline=new NetworkDeadline()

  if (input.lifecycle !== 'saved') {
    throw new Error('Only locally saved rides can be synchronized.')
  }
  if (input.syncState === 'synced') return input
  if (input.syncState === 'syncing') input=await saveLocalRide({...input,syncState:'failed',syncError:'Previous sync was interrupted. Retry when connected.'})
  if (input.syncState !== 'pending' && input.syncState !== 'failed') {
    throw new Error(`Ride cannot sync from state ${input.syncState}.`)
  }

  if(input.points.length<2)throw new Error('Not enough GPS points to sync. The ride remains on this phone.')

  if (input.distanceMethod === 'segments_v2') input = { ...input, metrics: calculateRideMetrics(input) }
  await assertCurrentUserOwnsRide(input, deadline)

  const attemptAt = new Date().toISOString()
  let ride = await saveLocalRide({
    ...input,
    syncState: transitionRideSync(input.syncState, 'syncing'),
    syncError: null,
    syncAttemptCount: input.syncAttemptCount + 1,
    lastSyncAttemptAt: attemptAt
  })

  try {
    await persistRideRow(ride, deadline)
    await persistRideGeometry(ride, deadline)
    const detailsBackupAt = await uploadRecordingDetails(ride, deadline)
    ride = await saveLocalRide({
      ...ride,
      detailsBackupAt,
      syncState: transitionRideSync(ride.syncState, 'synced'),
      syncError: null,
      syncedAt: new Date().toISOString()
    })
    return ride
  } catch (error) {
    const message = typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : 'Unknown synchronization error'
    ride = await saveLocalRide({
      ...ride,
      syncState: transitionRideSync(ride.syncState, 'failed'),
      syncError: message
    })
    throw error
  }
}

export type SyncQueueItem = {
  rideId: string
  title: string
  startedAt: string
  status: 'synced' | 'failed'
  error: string | null
}
export type SyncQueueResult = {
  total: number
  attempted: number
  synced: number
  failed: number
  remaining: number
  stoppedReason: 'completed' | 'offline' | 'cancelled'
  items: SyncQueueItem[]
}
export type SyncQueueSnapshot = SyncQueueResult & {
  busy: boolean
  currentRideId: string | null
  stopRequested: boolean
  error: string | null
}
const queues = new Map<string, { promise: Promise<SyncQueueResult>; stop: boolean }>()
const snapshots = new Map<string, SyncQueueSnapshot>()
const queueListeners = new Set<() => void>()
const emptyQueue = (): SyncQueueSnapshot => ({
  total: 0, attempted: 0, synced: 0, failed: 0, remaining: 0, stoppedReason: 'completed',
  items: [], busy: false, currentRideId: null, stopRequested: false, error: null
})
function publishQueue(userId: string, patch: Partial<SyncQueueSnapshot>): void {
  snapshots.set(userId, { ...(snapshots.get(userId) ?? emptyQueue()), ...patch })
  for (const listener of queueListeners) { try { listener() } catch { /* A screen cannot interrupt uploads. */ } }
}
export function getSyncQueueSnapshot(userId: string): SyncQueueSnapshot {
  const s = snapshots.get(userId) ?? emptyQueue()
  return { ...s, items: s.items.map(item => ({ ...item })) }
}
export function subscribeToSyncQueue(listener: () => void): () => void {
  queueListeners.add(listener)
  return () => { queueListeners.delete(listener) }
}
export function stopSyncQueue(userId: string): void {
  const queue = queues.get(userId)
  if (queue) { queue.stop = true; publishQueue(userId, { stopRequested: true }) }
}
/** Local connection evidence only. A timeout or a ride-specific backend error does not prove offline. */
async function confirmedOffline(): Promise<boolean> {
  try {
    const Network = await import('expo-network')
    const state = await new NetworkDeadline(1500).run(() => Network.getNetworkStateAsync())
    return state.isConnected === false || state.isInternetReachable === false
  } catch { return false }
}
export function syncPendingRides(userId: string): Promise<SyncQueueResult> {
  const existing = queues.get(userId)
  if (existing) return existing.promise
  const control = { stop: false, promise: Promise.resolve(null as unknown as SyncQueueResult) }
  // Defer execution until the control is registered, so even immediate cancellation is observed.
  const operation = Promise.resolve().then(async () => {
    publishQueue(userId, { ...emptyQueue(), busy: true })
    const candidates = (await listSyncCandidates(userId)).filter(ride => ride.userId === userId && ride.lifecycle === 'saved')
    let attempted = 0, synced = 0, failed = 0
    const items: SyncQueueItem[] = []
    let stoppedReason: SyncQueueResult['stoppedReason'] = 'completed'
    publishQueue(userId, { total: candidates.length, remaining: candidates.length, stopRequested: control.stop })
    if (control.stop) stoppedReason = 'cancelled'
    else if (candidates.length && await confirmedOffline()) stoppedReason = 'offline'
    if (stoppedReason === 'completed') for (const ride of candidates) {
      if (control.stop) { stoppedReason = 'cancelled'; break }
      attempted++
      publishQueue(userId, { attempted, currentRideId: ride.id, remaining: candidates.length - attempted })
      try {
        await syncRide(ride)
        synced++
        items.push({ rideId: ride.id, title: ride.title || 'Untitled ride', startedAt: ride.startedAt ?? ride.createdAt, status: 'synced', error: null })
      } catch (error) {
        failed++
        const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Synchronization failed. Ride remains on this phone.'
        items.push({ rideId: ride.id, title: ride.title || 'Untitled ride', startedAt: ride.startedAt ?? ride.createdAt, status: 'failed', error: message })
        publishQueue(userId, { failed, synced, items: [...items] })
        if (await confirmedOffline()) { stoppedReason = 'offline'; break }
        // A bad ride does not stop other saved rides. Its own failed/pending state remains retryable.
      }
      publishQueue(userId, { failed, synced, items: [...items] })
    }
    const result: SyncQueueResult = { total: candidates.length, attempted, synced, failed,
      remaining: candidates.length - attempted, stoppedReason, items }
    publishQueue(userId, { ...result, busy: false, currentRideId: null, stopRequested: false })
    return result
  }).catch(error => {
    publishQueue(userId, { busy: false, currentRideId: null, stopRequested: false,
      error: error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Saved rides could not be loaded. Retry.' })
    throw error
  }).finally(() => { queues.delete(userId) })
  control.promise = operation
  queues.set(userId, control)
  return operation
}

