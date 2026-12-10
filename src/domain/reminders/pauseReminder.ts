import type { RidePoint } from '../rides/types'
import { distanceBetweenPointsKm } from '../rides/metrics'
export type ReminderInterval = 'once' | 60000 | 120000 | 300000
export type ReminderConfig = { enabled: boolean; interval: ReminderInterval; method: 'notification' | 'vibration' | 'both' }
export const DEFAULT_REMINDER: ReminderConfig = { enabled: false, interval: 120000, method: 'both' }
export const MOVEMENT_POLICY = { maxAccuracyM: 25, maxAgeMs: 20000, maxGapMs: 30000, windowMs: 300000, minDurationMs: 25000, minDisplacementM: 75, minObservations: 4, maxSpeedMps: 25, motionExpiresMs: 30000 }
export type ReminderPhase = 'disabled' | 'inactive' | 'monitoring' | 'suspected' | 'confirmed' | 'reminder_active' | 'resuming' | 'ended' | 'suspended'
export type ReminderState = { phase: ReminderPhase; samples: RidePoint[]; lastTimestamp: number; lastMotionAt: number; lastReminderAt: number | null; alertedOnce: boolean }
export const initialReminder = (): ReminderState => ({ phase: 'monitoring', samples: [], lastTimestamp: 0, lastMotionAt: 0, lastReminderAt: null, alertedOnce: false })
export type ReminderDecision = { state: ReminderState; alert: boolean; reason: string; displacementM?: number; durationMs?: number }
/** Pure experimental detector. Monitoring samples never enter a LocalRide. */
export function observePausedMovement(previous: ReminderState, point: RidePoint, now: number, config: ReminderConfig): ReminderDecision {
  if (!config.enabled) return {state:{...initialReminder(),phase:'disabled'},alert:false,reason:'disabled'}
  let state = {...previous,samples:previous.samples.slice()}
  if (!Number.isFinite(point.timestamp) || point.timestamp <= state.lastTimestamp) return {state,alert:false,reason:'invalid_or_out_of_order_timestamp'}
  if (!Number.isFinite(point.latitude)||Math.abs(point.latitude)>90||!Number.isFinite(point.longitude)||Math.abs(point.longitude)>180 || point.accuracyM==null || !Number.isFinite(point.accuracyM)||point.accuracyM<0||point.accuracyM>MOVEMENT_POLICY.maxAccuracyM || now-point.timestamp<0 || now-point.timestamp>MOVEMENT_POLICY.maxAgeMs) {
    // A bad observation cannot preserve an indefinitely confirmed movement state.
    state={...state,lastTimestamp:point.timestamp,samples:[],phase:'suspended',lastMotionAt:0}
    return {state,alert:false,reason:'inaccurate_stale_or_invalid_fix'}
  }
  const last=state.samples.at(-1)
  state.lastTimestamp=point.timestamp
  if(last && point.timestamp-last.timestamp>MOVEMENT_POLICY.maxGapMs) state={...state,samples:[],phase:'suspended',lastMotionAt:0}
  const anchor=state.samples.at(-1)
  if(anchor){
    const step=distanceBetweenPointsKm(anchor,point)*1000, seconds=(point.timestamp-anchor.timestamp)/1000
    if(step/seconds>MOVEMENT_POLICY.maxSpeedMps){
      // Exclude isolated jumps; begin a new candidate window, never count the jump.
      return {state:{...state,samples:[point],phase:'monitoring',lastMotionAt:0},alert:false,reason:'implausible_jump'}
    }
    const uncertainty=Math.max(3,Math.min(anchor.accuracyM??25,point.accuracyM)/2)
    if(step>=uncertainty) state.lastMotionAt=point.timestamp
  }
  state.samples=[...state.samples,point].filter(p=>point.timestamp-p.timestamp<=MOVEMENT_POLICY.windowMs).slice(-36)
  if(state.lastMotionAt && point.timestamp-state.lastMotionAt>MOVEMENT_POLICY.motionExpiresMs){
    state={...state,phase:'suspended',samples:[point],lastMotionAt:0}
    return {state,alert:false,reason:'movement_stopped'}
  }
  const first=state.samples[0]!,durationMs=point.timestamp-first.timestamp
  const displacementM=distanceBetweenPointsKm(first,point)*1000
  const motionSteps=state.samples.slice(1).filter((p,i)=>distanceBetweenPointsKm(state.samples[i]!,p)*1000>=Math.max(3,Math.min(state.samples[i]!.accuracyM??25,p.accuracyM??25)/2)).length
  const confirmed=state.samples.length>=MOVEMENT_POLICY.minObservations && motionSteps>=3 && durationMs>=MOVEMENT_POLICY.minDurationMs && displacementM>=MOVEMENT_POLICY.minDisplacementM && state.lastMotionAt>0 && point.timestamp-state.lastMotionAt<=MOVEMENT_POLICY.motionExpiresMs
  if(!confirmed){state.phase=motionSteps>0?'suspected':'monitoring';return {state,alert:false,reason:'insufficient_sustained_movement',displacementM,durationMs}}
  state.phase='confirmed'
  const due=!state.alertedOnce || (config.interval!=='once' && state.lastReminderAt!==null && now-state.lastReminderAt>=config.interval)
  if(!due)return {state:{...state,phase:'reminder_active'},alert:false,reason:'interval_not_due',displacementM,durationMs}
  const repeated=state.alertedOnce
  state={...state,phase:'reminder_active',lastReminderAt:now,alertedOnce:true}
  return {state,alert:true,reason:repeated?'repeat':'first',displacementM,durationMs}
}
