import AsyncStorage from '@react-native-async-storage/async-storage'
import type { LocalRide } from '../../domain/rides/types'

const discardedKey = (id: string) => `@cyclebud/rides/discarded/${id}/v1`
export async function isRideDiscarded(id: string): Promise<boolean> {
  return (await AsyncStorage.getItem(discardedKey(id))) === 'true'
}

const INDEX_KEY = '@cyclebud/rides/index/v1'
const rideKey = (id: string) => `@cyclebud/rides/${id}/v1`

// Serialize index updates too: syncing a saved ride can overlap GPS writes.
let writes: Promise<unknown> = Promise.resolve()
function serializeWrite<T>(work: () => Promise<T>): Promise<T> {
  const result = writes.then(work)
  writes = result.catch(() => undefined)
  return result
}

async function readIndex(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(INDEX_KEY)
  if (raw === null) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.some(value => typeof value !== 'string')) throw new Error('Invalid ride index')
    return parsed as string[]
  } catch {
    throw new Error('The saved ride index could not be read. Existing data was kept. Do not clear app data; ask for help.')
  }
}

async function writeIndex(ids: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify([...new Set(ids)]))
}

export function saveLocalRide(ride: LocalRide): Promise<LocalRide> {
  return serializeWrite(async () => {
  if (await isRideDiscarded(ride.id)) throw new Error('This ride was discarded and cannot be saved again.')
  const now = new Date().toISOString()
  const checkpointed: LocalRide = {
    ...ride,
    lastCheckpointAt: now,
    updatedAt: now
  }
  const payload = JSON.stringify(checkpointed)
  const ids = await readIndex()
  // Register a new UUID before its first payload write. If the second write
  // fails or the process stops, a later retry uses the same indexed UUID.
  // Existing checkpoints do not depend on rewriting the index for every fix.
  if (!ids.includes(ride.id)) await writeIndex([ride.id, ...ids])
  await AsyncStorage.setItem(rideKey(ride.id), payload)
  return checkpointed
  })
}

function normalizeLocalRide(parsed: LocalRide): LocalRide {
  // Alpha builds may have checkpoints written before these durability fields existed.
  // Defaults keep recovery forward-compatible without pretending missing ride data exists.
  return {
    ...parsed,
    pauseStartedAt: parsed.pauseStartedAt ?? null,
    accumulatedPausedSec: parsed.accumulatedPausedSec ?? parsed.metrics?.pausedTimeSec ?? 0,
    syncAttemptCount: parsed.syncAttemptCount ?? 0,
    lastSyncAttemptAt: parsed.lastSyncAttemptAt ?? null,
    syncedAt: parsed.syncedAt ?? null
  }
}

export async function loadLocalRide(id: string): Promise<LocalRide | null> {
  if (await isRideDiscarded(id)) return null
  const raw = await AsyncStorage.getItem(rideKey(id))
  if (!raw) return null
  try {
    return normalizeLocalRide(JSON.parse(raw) as LocalRide)
  } catch {
    return null
  }
}

export async function listLocalRides(): Promise<LocalRide[]> {
  const ids = await readIndex()
  const values = await Promise.all(ids.map(loadLocalRide))
  return values.filter((ride): ride is LocalRide => Boolean(ride))
}

export async function findRecoverableRide(userId?: string): Promise<LocalRide | null> {
  const rides = await listLocalRides()
  return (
    rides
      .filter(ride => !userId || ride.userId === userId)
      .filter(ride => ['active', 'paused', 'ending', 'review'].includes(ride.lifecycle))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null
  )
}

export async function listSyncCandidates(userId?: string, includeHeld=false): Promise<LocalRide[]> {
  const rides = await listLocalRides()
  return rides
    .filter(ride => (!userId || ride.userId === userId) && ride.lifecycle === 'saved')
    .filter(ride => includeHeld || !ride.bulkRetryPaused)
    .filter(ride => ride.syncState === 'pending' || ride.syncState === 'failed' || ride.syncState === 'syncing')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export function holdBulkRetry(userId:string,id:string,hold:boolean):Promise<void>{
 return serializeWrite(async()=>{
   const r=await loadLocalRide(id)
   if(!r || r.userId!==userId || r.lifecycle!=='saved' || r.syncState!=='failed')throw Error('Only your saved, failed ride can change bulk retry.')
   await AsyncStorage.setItem(rideKey(id),JSON.stringify({...r,bulkRetryPaused:hold}))
 })
}

export function deleteLocalRide(id: string): Promise<void> {
  return serializeWrite(async () => {
  const ids = await readIndex()
  await Promise.all([
    AsyncStorage.removeItem(rideKey(id)),
    writeIndex(ids.filter(existing => existing !== id))
  ])
  })
}

export async function listRecentLocalRides(userId: string, limit = 3): Promise<LocalRide[]> {
  const rides = await listLocalRides()
  return rides
    .filter(ride => ride.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(0, limit))
}

/** Durable tombstone prevents late writes/restarts from resurrecting this UUID. */
export function discardLocalRide(id: string, releasePayloadFirst = false): Promise<void> {
  return serializeWrite(async () => {
    if (releasePayloadFirst) await AsyncStorage.removeItem(rideKey(id))
    await AsyncStorage.setItem(discardedKey(id), 'true')
    // Once tombstoned, all reads and saves reject this ride, even if cleanup fails.
    try {
      await AsyncStorage.removeItem(rideKey(id))
      const ids = await readIndex()
      await writeIndex(ids.filter(existing => existing !== id))
    } catch { /* Logical deletion is durable; stale index entries remain invisible. */ }
  })
}

/** Reindex a known, readable local ride owned by the signed-in user.
 * This only repairs a known UUID; it does not scan or rewrite ride payloads. */
export function indexKnownLocalRide(id: string, userId: string): Promise<boolean> {
  return serializeWrite(async () => {
    const existing = await loadLocalRide(id)
    if (!existing || existing.id !== id || existing.userId !== userId) return false
    const ids = await readIndex()
    if (ids.includes(id)) return false
    await writeIndex([id, ...ids])
    return true
  })
}

/** Insert-only restore under the same lock as GPS/index writes. Never overwrites,
 * including corrupt local payloads or a previously discarded ride. */
export function restoreLocalRideIfAbsent(ride: LocalRide): Promise<boolean> {
  return serializeWrite(async () => {
    if (ride.lifecycle !== 'saved' || ride.syncState !== 'synced') throw new Error('Only completed cloud rides can be restored.')
    if (await isRideDiscarded(ride.id)) return false
    if (await AsyncStorage.getItem(rideKey(ride.id)) !== null) {
      // Repair an index write interrupted after the payload was saved.
      const ids=await readIndex(); if(!ids.includes(ride.id))await writeIndex([ride.id,...ids])
      return false
    }
    const payload=JSON.stringify(ride)
    const ids=await readIndex()
    if(!ids.includes(ride.id))await writeIndex([ride.id,...ids])
    await AsyncStorage.setItem(rideKey(ride.id),payload)
    return true
  })
}

export function markRecordingBackup(id:string,userId:string,at:string):Promise<void> {
  return serializeWrite(async()=>{
    const ride=await loadLocalRide(id)
    if(!ride || ride.userId!==userId || ride.lifecycle!=='saved')throw new Error('Local ride changed; backup status was not updated.')
    await AsyncStorage.setItem(rideKey(id),JSON.stringify({...ride,detailsBackupAt:at}))
  })
}

export function cacheRideCounties(id:string,userId:string,coverage:NonNullable<LocalRide['countyCoverage']>,at:string):Promise<void>{
 return serializeWrite(async()=>{
  const ride=await loadLocalRide(id)
  if(!ride||ride.userId!==userId||ride.lifecycle!=='saved')return
  await AsyncStorage.setItem(rideKey(id),JSON.stringify({...ride,countyCoverage:coverage,countyCoverageAt:at}))
 })
}
