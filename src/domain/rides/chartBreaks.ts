export type ChartBreak = { pointIndex: number; timestamp: number | null; reason: string }
export function summarizeChartBreaks(events: readonly ChartBreak[]) {
  const counts: Record<string, number> = {}
  for (const event of events) counts[event.reason] = (counts[event.reason] ?? 0) + 1
  return { counts, total: events.length, recent: events.slice(-120), truncated: events.length > 120 }
}
