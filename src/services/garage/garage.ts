import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
import { validOwnershipDate } from '../../domain/garage/bikeProfile'

export const BIKE_TYPES = ['road', 'mountain', 'gravel', 'commuter', 'touring', 'hybrid', 'other'] as const
export type BikeType = typeof BIKE_TYPES[number]
export type Bike = { id: string; user_id: string; name: string; type: BikeType; brand: string | null; model: string | null; notes?: string | null; frame_identifier?: string | null; ownership_date?: string | null; retired_at?: string | null }
export type BikeActivity = { bikeId: string; distanceKm: number; rideCount: number }
export type BikeDraft = { id: string; name: string; type: BikeType; brand: string; model: string; notes?: string; frameIdentifier?: string; ownershipDate?: string }
export type GarageSnapshot = { bikes: Bike[]; activity: BikeActivity[] | null; activityAsOf: string | null }
export type GarageResult = GarageSnapshot & {
  activitySource: 'live' | 'cached' | 'unavailable'
  profileError: string | null
  activityError: string | null
  cacheWarning: boolean
}
const key = (userId: string) => '@cyclebud/garage/v1/' + userId
const activityKey = (userId: string) => '@cyclebud/garage/activity/v1/' + userId
const bikeColumns = 'id,user_id,name,type,brand,model,notes,frame_identifier,ownership_date,retired_at' as const
// A retirement response can outlive its screen. Never re-offer a known retired bike in this process.
const confirmedLifecycle = new Map<string, Bike>()
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const errorText = (error: unknown) => {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return typeof error === 'string' ? error : 'Connection unavailable. Retry when online.'
}
let cacheWrites: Promise<unknown> = Promise.resolve()
const cacheRevisions = new Map<string, number>()
function nextCacheRevision(userId: string): number {
  const next = (cacheRevisions.get(userId) ?? 0) + 1
  cacheRevisions.set(userId, next)
  return next
}
function writeCache<T>(work: () => Promise<T>): Promise<T> {
  const next = cacheWrites.then(work)
  cacheWrites = next.catch(() => undefined)
  return next
}
export function isBike(value: unknown, userId: string): value is Bike {
  if (!value || typeof value !== 'object') return false
  const b = value as Bike
  return typeof b.id === 'string' && uuid.test(b.id) && b.user_id === userId &&
    typeof b.name === 'string' && b.name.trim().length > 0 && BIKE_TYPES.includes(b.type) &&
    (b.brand === null || typeof b.brand === 'string') && (b.model === null || typeof b.model === 'string') &&
    [b.notes, b.frame_identifier, b.ownership_date].every(v => v == null || typeof v === 'string') &&
    (b.retired_at == null || (typeof b.retired_at === 'string' && Number.isFinite(Date.parse(b.retired_at))))
}
function isActivity(value: unknown): value is BikeActivity {
  if (!value || typeof value !== 'object') return false
  const a = value as BikeActivity
  return typeof a.bikeId === 'string' && uuid.test(a.bikeId) &&
    typeof a.distanceKm === 'number' && Number.isFinite(a.distanceKm) && a.distanceKm >= 0 &&
    Number.isSafeInteger(a.rideCount) && a.rideCount >= 0
}
async function loadAllCachedBikes(userId: string): Promise<Bike[]> {
  const raw = await AsyncStorage.getItem(key(userId))
  if (!raw) return []
  try {
    const rows: unknown = JSON.parse(raw)
    return Array.isArray(rows) ? rows.filter(row => isBike(row, userId)).map(row => confirmedLifecycle.get(userId + '/' + row.id) ?? row) : []
  } catch { return [] }
}
export async function loadCachedBikes(userId: string): Promise<Bike[]> {
  return (await loadAllCachedBikes(userId)).filter(b => !b.retired_at)
}
export async function loadCachedGarage(userId: string): Promise<GarageSnapshot> {
  const bikes = await loadAllCachedBikes(userId)
  const empty: GarageSnapshot = { bikes, activity: null, activityAsOf: null }
  const raw = await AsyncStorage.getItem(activityKey(userId)).catch(() => null)
  if (!raw) return empty
  try {
    const s = JSON.parse(raw)
    if (!s || s.version !== 1 || s.userId !== userId || typeof s.confirmedAt !== 'string' ||
      !Number.isFinite(Date.parse(s.confirmedAt)) || !Array.isArray(s.activity) ||
      !s.activity.every(isActivity) || new Set(s.activity.map((a: BikeActivity) => a.bikeId)).size !== s.activity.length) return empty
    const ids = new Set(bikes.map(b => b.id))
    return { bikes, activity: s.activity.filter((a: BikeActivity) => ids.has(a.bikeId)), activityAsOf: s.confirmedAt }
  } catch { return empty }
}
function parseActivity(rows: unknown, userId: string): BikeActivity[] {
  if (!Array.isArray(rows)) throw new Error('Mileage totals could not be verified. Last confirmed totals were kept.')
  const result: BikeActivity[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object' || row.user_id !== userId ||
      row.recorded_activity_km === null || (typeof row.recorded_activity_km === 'string' && !row.recorded_activity_km.trim()) ||
      !['number', 'string'].includes(typeof row.recorded_activity_km)) throw new Error('Mileage totals could not be verified. Last confirmed totals were kept.')
    const item = { bikeId: row.bike_id, distanceKm: Number(row.recorded_activity_km), rideCount: row.completed_ride_count }
    if (!isActivity(item)) throw new Error('Mileage totals could not be verified. Last confirmed totals were kept.')
    result.push(item)
  }
  if (new Set(result.map(a => a.bikeId)).size !== result.length) throw new Error('Duplicate mileage totals received. Last confirmed totals were kept.')
  return result
}
export async function fetchGarage(userId: string): Promise<GarageResult> {
  const revision = nextCacheRevision(userId)
  let cacheWarning = false
  const cached = await loadCachedGarage(userId).catch(() => {
    cacheWarning = true
    return { bikes: [], activity: null, activityAsOf: null } as GarageSnapshot
  })
  // Independent reads: a metrics failure must not discard successfully fetched profiles.
  // Race the actual result, not just abort(), so an unresponsive transport cannot hold the UI forever.
  const [profiles, metrics] = await Promise.allSettled([
    new NetworkDeadline(12000).run(signal => supabase.from('bikes').select(bikeColumns).eq('user_id', userId).order('created_at').abortSignal(signal)).then(result => {
      if (result.error) throw result.error
      if (!Array.isArray(result.data) || !result.data.every(b => isBike(b, userId))) throw new Error('Bicycle profiles could not be verified. Cached bicycles were kept.')
      return result.data as Bike[]
    }),
    new NetworkDeadline(12000).run(signal => supabase.from('bike_activity_metrics').select('bike_id,user_id,recorded_activity_km,completed_ride_count').eq('user_id', userId).abortSignal(signal)).then(result => {
      if (result.error) throw result.error
      return { activity: parseActivity(result.data, userId), confirmedAt: new Date().toISOString() }
    })
  ])
  const bikes = profiles.status === 'fulfilled' ? profiles.value : cached.bikes
  const ids = new Set(bikes.map(b => b.id))
  const activity = metrics.status === 'fulfilled' ? metrics.value.activity : cached.activity
  const activityAsOf = metrics.status === 'fulfilled' ? metrics.value.confirmedAt : cached.activityAsOf
  await writeCache(async () => {
    // A refresh from a screen that has been left must not overwrite a newer refresh/save.
    if (cacheRevisions.get(userId) !== revision) return
    // Separate account-scoped keys preserve the original bike cache used by Home and Start Ride.
    if (profiles.status === 'fulfilled') {
      for (const b of profiles.value) confirmedLifecycle.set(userId + '/' + b.id, b)
      try { await AsyncStorage.setItem(key(userId), JSON.stringify(profiles.value)) } catch { cacheWarning = true }
    }
    if (metrics.status === 'fulfilled') {
      try {
        await AsyncStorage.setItem(activityKey(userId), JSON.stringify({
          version: 1, userId, confirmedAt: metrics.value.confirmedAt, activity: metrics.value.activity
        }))
      } catch { cacheWarning = true }
    }
  })
  return {
    bikes, activity: activity?.filter(a => ids.has(a.bikeId)) ?? null, activityAsOf,
    activitySource: metrics.status === 'fulfilled' ? 'live' : activity ? 'cached' : 'unavailable',
    profileError: profiles.status === 'rejected' ? errorText(profiles.reason) : null,
    activityError: metrics.status === 'rejected' ? errorText(metrics.reason) : null,
    cacheWarning
  }
}
export async function saveBike(userId: string, draft: BikeDraft): Promise<Bike> {
  const name = draft.name.trim(), brand = draft.brand.trim(), model = draft.model.trim()
  const notes = draft.notes?.trim(), frame = draft.frameIdentifier?.trim(), ownershipDate = draft.ownershipDate?.trim()
  if ((notes?.length ?? 0) > 2000 || (frame?.length ?? 0) > 120 || !validOwnershipDate(ownershipDate ?? '')) {
    throw new Error('Use a valid ownership date (YYYY-MM-DD, not in the future), notes up to 2000 characters and frame identifier up to 120 characters.')
  }
  if (!uuid.test(draft.id) || !name || name.length > 80 || brand.length > 80 || model.length > 80 || !BIKE_TYPES.includes(draft.type)) {
    throw new Error('Enter a bicycle name and keep each field within 80 characters.')
  }
  // Stable draft ID makes retry after an uncertain response update the same bike.
  // Owner RLS rejects an upsert targeting another account's bike.
  const result = await new NetworkDeadline(12000).run(signal => supabase.from('bikes').upsert({
    id: draft.id, user_id: userId, name, type: draft.type, brand: brand || null, model: model || null,
    ...(notes !== undefined ? { notes: notes || null } : {}),
    ...(frame !== undefined ? { frame_identifier: frame || null } : {}),
    ...(ownershipDate !== undefined ? { ownership_date: ownershipDate || null } : {})
  }, { onConflict: 'id' }).select(bikeColumns).abortSignal(signal).single())
  if (result.error) throw result.error
  if (!isBike(result.data, userId) || result.data.id!==draft.id || (ownershipDate!==undefined && (result.data.ownership_date??null)!==(ownershipDate||null))) throw new Error('The saved bike could not be verified. Retry this same form.')
  return result.data
}
export async function cacheSavedBike(userId: string, bike: Bike): Promise<void> {
  if (!isBike(bike, userId)) throw new Error('Bike belongs to a different account.')
  nextCacheRevision(userId)
  confirmedLifecycle.set(userId + '/' + bike.id, bike)
  await writeCache(async () => {
    const current = await loadAllCachedBikes(userId)
    await AsyncStorage.setItem(key(userId), JSON.stringify([...current.filter(b => b.id !== bike.id), bike]))
  })
}


/** Retry is idempotent; never deletes a bicycle or changes its historical ride links. */
export async function setBikeRetired(userId: string, bikeId: string, retired: boolean): Promise<Bike> {
  if (!uuid.test(bikeId)) throw new Error('Invalid bicycle identifier.')
  const result = await new NetworkDeadline(12000).run(signal => supabase.rpc('set_bike_retired', {
    p_bike_id: bikeId, p_retired: retired
  }).abortSignal(signal))
  if (result.error) throw result.error
  if (!isBike(result.data, userId) || !!result.data.retired_at !== retired) throw new Error('Bicycle status could not be confirmed. Refresh Garage before trying again.')
  confirmedLifecycle.set(userId + '/' + bikeId, result.data)
  return result.data
}
