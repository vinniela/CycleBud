import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import { initialReminder, observePausedMovement, type ReminderState, type ReminderConfig } from '../../domain/reminders/pauseReminder'
import type { LocalRide, RidePoint } from '../../domain/rides/types'
import { loadReminderConfig } from './reminderPreferences'
import { dismissReminder, requestReminderAlert } from './reminderAlerts'
import { journalEvent } from '../location/rideDiagnosticJournal'
const KEY='@cyclebud/recording/paused-monitor/v1'
export type PausedMonitor={rideId:string;userId:string;episode:string;acceptAfter:number;config:ReminderConfig;lastReminderAt:number|null;alertedOnce:boolean;lastReceivedAt?:number;phase:string}
// Coordinates exist ONLY in this bounded in-memory detector, never in persistent monitor state.
let detector: {episode:string;value:ReminderState}|null=null
export async function readPausedMonitor():Promise<PausedMonitor|null>{const raw=await AsyncStorage.getItem(KEY);return raw?JSON.parse(raw):null}
export async function makePausedMonitor(ride:LocalRide):Promise<PausedMonitor|null>{
  const config=await loadReminderConfig(ride.userId)
  if(!config.enabled||Platform.OS!=='android'||ride.lifecycle!=='paused')return null
  const existing=await readPausedMonitor()
  if(existing&&existing.rideId!==ride.id)throw Error('Another paused ride owns monitoring.')
  const episode=`${ride.id}:${ride.pauseStartedAt}`
  const same=existing?.episode===episode
  return {rideId:ride.id,userId:ride.userId,episode,acceptAfter:Date.now(),config,
    lastReminderAt:same?existing.lastReminderAt:null,alertedOnce:same?existing.alertedOnce:false,phase:'monitoring'}
}
export async function persistPausedMonitor(monitor:PausedMonitor):Promise<void>{await AsyncStorage.setItem(KEY,JSON.stringify(monitor))}
export async function clearPausedMonitor(rideId:string,reason:string):Promise<void>{
  const monitor=await readPausedMonitor()
  if(monitor&&monitor.rideId!==rideId)return
  await AsyncStorage.removeItem(KEY);detector=null
  await dismissReminder(rideId)
  if(monitor)journalEvent(rideId,{at:Date.now(),kind:'pause_reminder_cancelled',source:reason,episode:monitor.episode})
}
/** Caller owns the shared recorder command queue and validates the current paused ride. */
export async function consumePausedLocations(monitor:PausedMonitor,points:readonly RidePoint[],receivedAt:number):Promise<void>{
  if(!detector||detector.episode!==monitor.episode)detector={episode:monitor.episode,value:{...initialReminder(),lastReminderAt:monitor.lastReminderAt,alertedOnce:monitor.alertedOnce}}
  monitor={...monitor,lastReceivedAt:receivedAt}
  await persistPausedMonitor(monitor)
  for(const point of [...points].sort((a,b)=>a.timestamp-b.timestamp)){
    if(point.timestamp<monitor.acceptAfter){journalEvent(monitor.rideId,{at:receivedAt,kind:'pause_reminder_location_rejected',source:'before_monitor_session',episode:monitor.episode});continue}
    const previous=detector.value.phase
    const result=observePausedMovement(detector.value,point,receivedAt,monitor.config)
    detector.value=result.state
    monitor={...monitor,phase:result.state.phase,lastReceivedAt:receivedAt,lastReminderAt:result.state.lastReminderAt,alertedOnce:result.state.alertedOnce}
    // Persist alert eligibility BEFORE asking Android, preventing duplicate attempts after JS recreation.
    await persistPausedMonitor(monitor)
    journalEvent(monitor.rideId,{at:receivedAt,kind:'pause_reminder_location_received',source:result.reason,episode:monitor.episode,accuracyM:point.accuracyM??null,fixAgeMs:Math.max(0,receivedAt-point.timestamp),monitoringState:result.state.phase})
    if(previous!==result.state.phase)journalEvent(monitor.rideId,{at:receivedAt,kind:`pause_reminder_${result.state.phase}`,source:result.reason,episode:monitor.episode,displacementM:result.displacementM,durationMs:result.durationMs})
    if(result.alert){
      try {
        const outcome=await requestReminderAlert(monitor.rideId,monitor.episode,monitor.config)
        journalEvent(monitor.rideId,{at:Date.now(),kind:result.reason==='repeat'?'pause_reminder_repeat_triggered':'pause_reminder_triggered',source:monitor.config.method,episode:monitor.episode,intervalMs:monitor.config.interval==='once'?0:monitor.config.interval,alertRequested:outcome.requested,notificationPresented:outcome.presented})
      }catch{journalEvent(monitor.rideId,{at:Date.now(),kind:'pause_reminder_alert_failed',source:'notification_or_vibration_api',episode:monitor.episode,success:false})}
    }
  }
}
