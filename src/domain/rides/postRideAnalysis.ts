import type { ChartBreak } from './chartBreaks'
import type { LocalRide } from './types'
export type SpeedSample = { seconds: number; kmh: number }
export function formatDuration(seconds: number): string {
  const value = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(value / 3600), m = Math.floor(value % 3600 / 60), s = value % 60
  return h ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`
}
export function postRideAnalysis(ride: LocalRide) {
  const start = Date.parse(ride.startedAt ?? ride.createdAt)
  const end = ride.endedAt ? Date.parse(ride.endedAt) : Infinity
  const boundaries = new Map((ride.recordingBreaks ?? []).map(b => [b.pointIndex,b.reason]))
  const segments: SpeedSample[][] = []
  const breaks: ChartBreak[] = []
  let segment: SpeedSample[] = [], previous = 0, lastSeen = 0, eligible = 0, peak: number | null = null
  const flush = () => { if (segment.length) segments.push(segment); segment = []; previous = 0 }
  for (const [index,p] of ride.points.entries()) {
    const stop = (reason: string) => { breaks.push({pointIndex:index,timestamp:Number.isFinite(p.timestamp)?p.timestamp:null,reason}); flush() }
    if (boundaries.has(index)) stop(boundaries.get(index)!)
    const validTime = Number.isFinite(p.timestamp) && p.timestamp >= start && p.timestamp <= end && p.timestamp > lastSeen
    if (Number.isFinite(p.timestamp)) lastSeen = Math.max(lastSeen, p.timestamp)
    if (!validTime) { stop('invalid_or_out_of_order_timestamp'); continue }
    if (!Number.isFinite(p.latitude) || Math.abs(p.latitude)>90 || !Number.isFinite(p.longitude) || Math.abs(p.longitude)>180) { stop('invalid_coordinates'); continue }
    if (p.speedMps == null || !Number.isFinite(p.speedMps) || p.speedMps < 0) { stop('missing_or_invalid_speed'); continue }
    if (p.accuracyM == null || !Number.isFinite(p.accuracyM) || p.accuracyM < 0 || p.accuracyM > 30) { stop('horizontal_accuracy'); continue }
    if (previous && p.timestamp - previous > 15000) stop('gap_over_15s')
    const kmh = p.speedMps * 3.6
    if (!Number.isFinite(kmh)) { flush(); continue }
    segment.push({ seconds: (p.timestamp - start)/1000, kmh }); previous = p.timestamp
    eligible++; peak = Math.max(peak ?? 0, kmh)
  }
  flush()
  const unpaused = Math.max(0, ride.metrics.durationSec - ride.metrics.pausedTimeSec)
  return { segments, breaks, eligible, omitted: ride.points.length - eligible, peak,
    durationSec: Math.max(ride.metrics.durationSec, ...segments.map(s => s.at(-1)?.seconds ?? 0)),
    averageKmh: unpaused > 0 ? ride.metrics.distanceKm * 3600 / unpaused : null, unpaused }
}
