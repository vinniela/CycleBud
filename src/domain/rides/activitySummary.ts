import type { LocalRide } from './types'

export type ActivityPeriod = 'today' | 'week' | 'month' | 'year'

/** Calendar periods use the phone's local timezone. Only saved rides on this phone count. */
export function activitySummary(rides: readonly LocalRide[], userId: string, period: ActivityPeriod, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7)) // Monday
  if (period === 'month') start.setDate(1)
  if (period === 'year') { start.setMonth(0); start.setDate(1) }
  const seen = new Set<string>()
  let count = 0, distanceKm = 0, unavailableDistances = 0
  for (const ride of rides) {
    if (ride.userId !== userId || ride.lifecycle !== 'saved' || seen.has(ride.id)) continue
    const when = Date.parse(ride.startedAt ?? ride.createdAt)
    if (!Number.isFinite(when) || when < start.getTime() || when > now.getTime()) continue
    seen.add(ride.id); count++
    const distance = ride.metrics?.distanceKm
    if (typeof distance === 'number' && Number.isFinite(distance) && distance >= 0) distanceKm += distance
    else unavailableDistances++
  }
  return { count, distanceKm, unavailableDistances }
}
