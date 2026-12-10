import type { RidePoint, RideBreak } from './types'
export const MAP_GAP_MS = 60_000
export type MapCoordinate = [number, number]
export function prepareRoute(points: readonly RidePoint[], breaks: readonly RideBreak[] = []) {
  const segments: MapCoordinate[][] = []
  const gaps: MapCoordinate[][] = []
  const pauses: MapCoordinate[][] = []
  const restarts: MapCoordinate[][] = []
  const boundaries = new Map<number, RideBreak['reason']>()
  for (const boundary of breaks) {
    if (boundaries.get(boundary.pointIndex) !== 'pause') boundaries.set(boundary.pointIndex, boundary.reason)
  }
  let lastTimestamp = 0
  const valid: MapCoordinate[] = []
  let segment: MapCoordinate[] = []
  let previous: RidePoint | null = null
  let omitted = 0
  for (const [index, point] of points.entries()) {
    if (!Number.isFinite(point.latitude) || Math.abs(point.latitude) > 85.05112878 ||
        !Number.isFinite(point.longitude) || Math.abs(point.longitude) > 180 ||
        !Number.isFinite(point.timestamp) || point.timestamp <= 0 ||
        (point.timestamp <= lastTimestamp)) {
      if (segment.length) segments.push(segment)
      segment = []
      previous = null
      omitted++
      continue
    }
    lastTimestamp = point.timestamp
    const coordinate: MapCoordinate = [point.latitude, point.longitude]
    const boundary = boundaries.get(index)
    if (previous && (boundary || point.timestamp - previous.timestamp > MAP_GAP_MS)) {
      if (segment.length) segments.push(segment)
      const target = boundary === 'pause' ? pauses : boundary === 'restart' ? restarts : gaps
      target.push([[previous.latitude, previous.longitude], coordinate])
      segment = []
    }
    segment.push(coordinate)
    valid.push(coordinate)
    previous = point
  }
  if (segment.length) segments.push(segment)
  return { segments, gaps, pauses, restarts, coordinates: valid, omitted }
}
