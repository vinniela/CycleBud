import type { LocalRide } from './types'

export function liveSpeed(ride: LocalRide, acceptAfter: number | null, now: number): { kmh: number | null; label: string } {
  if (ride.lifecycle !== 'active') return { kmh: null, label: ride.lifecycle === 'paused' ? 'Paused' : 'Not recording' }
  const point = ride.points[ride.points.length - 1]
  const cutoff = acceptAfter ?? Date.parse(ride.startedAt ?? ride.createdAt)
  if (!point || point.timestamp < cutoff) return { kmh: null, label: 'Waiting for current-session GPS' }
  const age = now - point.timestamp
  if (age < 0 || age > 15000) return { kmh: null, label: 'Unavailable — GPS reading is stale' }
  if (point.speedMps == null || !Number.isFinite(point.speedMps) || point.speedMps < 0) return { kmh: null, label: 'Unavailable — GPS speed not supplied' }
  if (point.accuracyM == null || !Number.isFinite(point.accuracyM) || point.accuracyM < 0 || point.accuracyM > 30) return { kmh: null, label: 'Unavailable — position accuracy is uncertain' }
  return { kmh: point.speedMps * 3.6, label: 'GPS speed estimate' }
}
