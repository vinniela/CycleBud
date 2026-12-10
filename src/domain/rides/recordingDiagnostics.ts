import thresholds from './healthThresholds.json'
import { summarizeChartBreaks } from './chartBreaks'
import appConfig from '../../../app.json'
import type { LocalRide, RidePoint } from './types'
import type { DiagnosticJournal } from '../../services/location/rideDiagnosticJournal'
import { postRideAnalysis } from './postRideAnalysis'
import { elevationAnalysis } from './elevation'

export type RecordingDelivery = {
  receivedAt: number
  appState: string
  delivered: number
  accepted: number
  beforeSession: number
  invalid: number
  duplicate?:number; outOfOrder?:number
  duplicateOrOlder: number
  oldestFixAt?:number|null
  newestFixAt: number | null
  newestFixDelayMs: number | null
}
export type RecordingDiagnostics = {
  policy: 'time_3s_no_distance_gate_v1'
  since: number
  delivered: number
  accepted: number
  beforeSession: number
  invalid: number
  duplicate?:number; outOfOrder?:number
  duplicateOrOlder: number
  batches: number
  firstObservedFixAt?:number; lastObservedFixAt?:number; maxReceiptIntervalMs?:number
  maxNewestFixDelayMs: number
  recent: RecordingDelivery[]
  interruptions?: RecordingDelivery[]
}
export function addDelivery(previous: RecordingDiagnostics | undefined, delivery: RecordingDelivery): RecordingDiagnostics {
  const base = previous ?? { policy: 'time_3s_no_distance_gate_v1' as const, since: delivery.receivedAt,
    delivered: 0, accepted: 0, beforeSession: 0, invalid: 0, duplicateOrOlder: 0, batches: 0, maxNewestFixDelayMs: 0, recent: [] }
  const previousDelivery = base.recent.at(-1)
  const interrupted = (delivery.newestFixDelayMs ?? 0) > 60000 || (previousDelivery !== undefined && delivery.receivedAt - previousDelivery.receivedAt > 60000)
  return { ...base, duplicate:(base.duplicate??0)+(delivery.duplicate??0),outOfOrder:(base.outOfOrder??0)+(delivery.outOfOrder??0), firstObservedFixAt:base.firstObservedFixAt??delivery.oldestFixAt??delivery.newestFixAt??undefined,lastObservedFixAt:delivery.newestFixAt===null?base.lastObservedFixAt:Math.max(base.lastObservedFixAt??0,delivery.newestFixAt),
    maxReceiptIntervalMs:Math.max(base.maxReceiptIntervalMs??0,previousDelivery?delivery.receivedAt-previousDelivery.receivedAt:0),
    interruptions: interrupted ? [...(base.interruptions ?? []), ...(previousDelivery ? [previousDelivery] : []), delivery].slice(-100) : base.interruptions, delivered: base.delivered + delivery.delivered, accepted: base.accepted + delivery.accepted,
    beforeSession: base.beforeSession + delivery.beforeSession, invalid: base.invalid + delivery.invalid,
    duplicateOrOlder: base.duplicateOrOlder + delivery.duplicateOrOlder, batches: base.batches + 1,
    maxNewestFixDelayMs: Math.max(base.maxNewestFixDelayMs, delivery.newestFixDelayMs ?? 0),
    recent: [...base.recent, delivery].slice(-30) }
}
export function recordedGaps(ride: LocalRide) {
  const breaks = new Map((ride.recordingBreaks ?? []).map(b => [b.pointIndex, b.reason]))
  const gaps: { afterPoint: number; seconds: number; reason: string; from: number; to: number }[] = []
  for (let i = 1; i < ride.points.length; i++) {
    const a = ride.points[i - 1]!, b = ride.points[i]!
    const seconds = (b.timestamp - a.timestamp) / 1000
    if (seconds > 60) gaps.push({ afterPoint: i - 1, seconds, reason: breaks.get(i) ?? 'unclassified', from: a.timestamp, to: b.timestamp })
  }
  return gaps
}
/** Shareable text omits coordinates, user ID, email and bicycle name. */
export function recordingCoverage(ride: LocalRide, journal: DiagnosticJournal | null, now = Date.now(), thresholdMs = 15000) {
  const start = Date.parse(ride.startedAt ?? '')
  const end = ride.endedAt ? Date.parse(ride.endedAt) : now
  const windows: { from: number; to: number; source: string }[] = []
  let opened: { from: number; source: string } | null = null
  let malformed=false
  const nativeControls=ride.recordingEngine==='kotlin_v1' ? ride.kotlinControls : undefined
  let nativeOpen=false
  const controls=nativeControls ? nativeControls.flatMap(c=>{
    if((c.action==='start'||c.action==='resume')&&!nativeOpen){nativeOpen=true;return [{kind:'interval_start',at:c.at,acceptAfter:c.at,source:'native_sqlite_control'}]}
    if((c.action==='pause'||c.action==='end')&&nativeOpen){nativeOpen=false;return [{kind:'interval_end',at:c.at,acceptAfter:c.at,source:'native_sqlite_control'}]}
    return []
  }) : journal?.controlEvents??[]
  for (const event of [...controls].sort((a, b) => a.at - b.at)) {
    if(!Number.isFinite(event.at))malformed=true
    if (event.kind === 'interval_start') {
      if(opened || !Number.isFinite(event.acceptAfter??event.at))malformed=true
      if (opened) windows.push({ ...opened, to: event.at })
      opened = { from: event.acceptAfter ?? event.at, source: event.source }
    } else if (event.kind === 'interval_end' && opened) {
      windows.push({ ...opened, to: event.at }); opened = null
    } else if(event.kind==='interval_end')malformed=true
  }
  if (opened) windows.push({ ...opened, to: end })
  const partial=malformed || (!nativeControls&&(journal?.journalWriteFailures??0)>0) || windows.some(w=>w.to<w.from) || (!nativeControls&&(journal?.controlTotal??0)>(journal?.controlEvents?.length??0)) ||
    (windows.length>0 && Number.isFinite(start) && windows[0]!.from-start>15000)
  const trustedIntervals = !partial && windows.length > 0 && (controls[0]?.kind === 'interval_start')
  if(partial)windows.length=0
  if (!windows.length && Number.isFinite(start) && Number.isFinite(end)) windows.push({ from: start, to: end, source: 'legacy_interval_pause_timing_unknown' })
  const missing: { from: number; to: number; seconds: number; position: 'leading' | 'internal' | 'trailing' | 'whole_interval'; source: string }[] = []
  for (const window of windows) {
    const from = Math.max(Number.isFinite(start) ? start : window.from, window.from), to = Math.min(end, window.to)
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) continue
    const times = ride.points.map(p => p.timestamp).filter(t => Number.isFinite(t) && t >= from && t <= to).sort((a, b) => a - b)
    const add = (a: number, b: number, position: typeof missing[number]['position']) => {
      if (b - a > thresholdMs) missing.push({ from: a, to: b, seconds: (b - a) / 1000, position, source: window.source })
    }
    if (!times.length) { add(from, to, 'whole_interval'); continue }
    add(from, times[0]!, 'leading')
    for (let i = 1; i < times.length; i++) add(times[i - 1]!, times[i]!, 'internal')
    add(times.at(-1)!, to, 'trailing')
  }
  return { classification: !Number.isFinite(start)||!Number.isFinite(end)||end<=start||!trustedIntervals?'incomplete_interval_evidence':'timestamped_windows',thresholdSeconds: thresholdMs/1000, intervalEvidence: trustedIntervals ? 'timestamped_recording_controls' : 'incomplete_pause_timing_do_not_treat_as_unpaused_loss',
    recordingIntervals: windows, missingIntervals: missing,
    timeInMissingIntervalsSec: missing.reduce((total, item) => total + item.seconds, 0),
    explanation: 'Intervals over '+(thresholdMs/1000)+' seconds without saved fixes, not proof of movement or service failure. Explicit pauses excluded only when timestamped controls are available. Shorter sampling intervals are not classified as gaps.' }
}
export function recordingReport(ride: LocalRide, error: string | null, journal: DiagnosticJournal | null = null): string {
  const speed = postRideAnalysis(ride), altitude = elevationAnalysis(ride)
  let maxAcceptedIntervalMs=0, previous=0, previousSeq=0
  const missingSequences:{from:number;to:number}[]=[]
  let unsequenced=0, outOfOrderSequences=0
  for(const p of ride.points){
    if(previous)maxAcceptedIntervalMs=Math.max(maxAcceptedIntervalMs,p.timestamp-previous)
    previous=p.timestamp
    if(p.sequence===undefined){unsequenced++;continue}
    if(p.sequence<=previousSeq)outOfOrderSequences++
    if(p.sequence>previousSeq+1)missingSequences.push({from:previousSeq+1,to:p.sequence-1})
    previousSeq=p.sequence
  }
  const d=ride.recordingDiagnostics, now=Date.now()
  const coverage=ride.restoration?.kind==='summary'?null:recordingCoverage(ride,journal,now)
  const warningCoverage=coverage?recordingCoverage(ride,journal,now,thresholds.warn*1000):null
  const classification=!warningCoverage || warningCoverage.classification==='incomplete_interval_evidence' || !ride.points.length?'unknown':warningCoverage.missingIntervals.length?'observed_intervals_without_fixes':'no_interval_over_threshold_in_observed_windows'
  return JSON.stringify({ reportVersion: 3, appVersion: appConfig.expo.version, rideId: ride.id,
    lifecycle: ride.lifecycle, startedAt: ride.startedAt, endedAt: ride.endedAt,
    savedPoints: ride.points.length, recordedDistanceKm: ride.metrics.distanceKm,
    firstFixAt: ride.points[0]?.timestamp ?? null, lastFixAt: ride.points.at(-1)?.timestamp ?? null,
    pipeline:{observedDelivered:d?.delivered??null,acceptedAtCommittedCheckpoints:d?.accepted??null,
      persistedPointCount:ride.points.length,firstPersistedFixAt:ride.points[0]?.timestamp??null,lastPersistedFixAt:ride.points.at(-1)?.timestamp??null,
      firstPersistenceAckAt:journal?.firstPersistAck??null,lastPersistenceAckAt:journal?.lastPersistAck??null,maxPersistenceIntervalMs:journal?.maxPersistInterval??null,
      maxJsCallbackIntervalMs:journal?.maxCallbackInterval??null,maxReceiptIntervalMs:d?.maxReceiptIntervalMs??null,maxAcceptedIntervalMs:ride.points.length>1?maxAcceptedIntervalMs:null,
      missingSequences,unsequenced,outOfOrderSequences,queueDepthMax:journal?.maxDepth??null,syncState:ride.syncState,detailsBackupAt:ride.detailsBackupAt??null,
      perPointRemoteAck:'not provided by ride-level synchronization', runtimeChanges:journal?.runtimeChanges??null,
      platformFixesNeverDelivered:'unobservable',journalCoverage:'bounded; unavailable evidence is not zero'},
    recordingBreaks: ride.recordingBreaks ?? null, gaps: recordedGaps(ride),
    diagnostics: ride.recordingDiagnostics ?? (ride.recordingEngine==='kotlin_v1'?'See nativeEngineReport; JS callback counters do not describe native recording.':'Not collected by this older recording'),
    gapAssessment:{classification, thresholdSeconds:thresholds.warn, note:'A gap measures missing timestamps. Unknown evidence never certifies a continuous route.'},
    coverage:coverage??'Original point timing unavailable',
    warningWindowCoverage:warningCoverage,
    diagnosticJournal: journal ?? 'Unavailable or not collected by this older build',
    chartDiagnostics: {
      speed: { usable: speed.eligible, omitted: speed.omitted, segments: speed.segments.length, breaks: summarizeChartBreaks(speed.breaks), segmentRanges: speed.segments.map(s=>({from:s[0]?.seconds,to:s.at(-1)?.seconds,samples:s.length})).slice(-120),
        missingOrInvalidSpeed: ride.points.filter(p => p.speedMps == null || !Number.isFinite(p.speedMps) || p.speedMps < 0).length },
      altitude: { usable: altitude.used, omitted: altitude.omitted, segments: altitude.segments.length, breaks: summarizeChartBreaks(altitude.breaks), segmentRanges: altitude.segments.map(s=>({from:s[0]?.seconds,to:s.at(-1)?.seconds,samples:s.length})).slice(-120),
        missingOrInvalidAltitude: ride.points.filter(p => p.altitudeM == null || !Number.isFinite(p.altitudeM) || p.altitudeM < -500 || p.altitudeM > 9000).length,
        unusableVerticalAccuracy: ride.points.filter(p => p.altitudeAccuracyM != null && (!Number.isFinite(p.altitudeAccuracyM) || p.altitudeAccuracyM < 0 || p.altitudeAccuracyM > 20)).length },
      unusableHorizontalAccuracy: ride.points.filter(p => p.accuracyM == null || !Number.isFinite(p.accuracyM) || p.accuracyM < 0 || p.accuracyM > 30).length,
      explanation: 'Raw exclusion counts overlap. Altitude additionally rejects vertical jumps and groups shorter than five points. Both charts break at pauses/restarts and intervals over 15 seconds.' },
    limitations: ['Native service samples and handset logs cover observed times only. Unseen intervals and process termination reason remain unknown.', 'Runtime ID changes indicate a JS module instance change, not proof of an Android process death.', 'Network-provider availability is not internet connectivity.', 'Diagnostics are bounded; older observations may be omitted.'], error }, null, 2)
}
export function newestTimestamp(points: readonly RidePoint[]): number | null {
  let newest: number | null = null
  for (const point of points) if (Number.isFinite(point.timestamp)) newest = Math.max(newest ?? point.timestamp, point.timestamp)
  return newest
}
