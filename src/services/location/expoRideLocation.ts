import { readPausedMonitor, makePausedMonitor, persistPausedMonitor, clearPausedMonitor, consumePausedLocations } from '../reminders/pausedMonitor'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Alert, AppState, Platform } from 'react-native'
import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import * as Network from 'expo-network'
import { journalEvent, captureDiagnosticSnapshot } from './rideDiagnosticJournal'
import { replayNative, sealAndReplay, receiptBridge, nativeHealth } from './nativeReceipts'
import { stage, drain } from './rideInbox'
import { newestTimestamp } from '../../domain/rides/recordingDiagnostics'
import type { LocalRide } from '../../domain/rides/types'
import { loadLocalRide, listLocalRides, saveLocalRide, discardLocalRide, isRideDiscarded } from '../rides/localRideStore'
import {
  startRide, pauseRide, resumeRide,
  beginRideEnding, moveRideToReview, saveRideLocally
} from '../rides/rideController'

export const RIDE_LOCATION_TASK = 'cyclebud-ride-location-v1'
const ACTIVE_KEY = '@cyclebud/recording/active/v1'
const errorKey = (id: string) => `@cyclebud/recording/error/${id}/v1`
type ActiveRecording = { rideId: string; userId: string; acceptAfter: number }

// Task callbacks and screen commands share this queue. A rejection reaches its
// caller, but cannot poison later operations. Always reload inside the queue.
const nativeObservations=new Map<string,{at:number;state:string}>()
let outstanding=0
let operations: Promise<unknown> = Promise.resolve()
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  outstanding++
  const result = operations.then(work).finally(()=>{ outstanding-- })
  operations = result.catch(() => undefined)
  return result
}
const listeners = new Set<() => void>()
function notify() { for (const listener of listeners) listener() }
export function subscribeToRideRecording(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function recordingErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) return String(error.message)
  return typeof error === 'string' ? error : 'Recording operation failed.'
}
async function activeRecording(): Promise<ActiveRecording | null> {
  const raw = await AsyncStorage.getItem(ACTIVE_KEY)
  if (!raw) return null
  const value = JSON.parse(raw) as ActiveRecording
  if (typeof value.rideId !== 'string' || typeof value.userId !== 'string' || !Number.isFinite(value.acceptAfter)) {
    throw new Error('Recording recovery data is invalid. Keep the app data and report this error.')
  }
  return value
}
async function ownedRide(seed: LocalRide, replay=true): Promise<LocalRide> {
  if (await isRideDiscarded(seed.id)) throw new Error('This ride has been discarded.')
  const owner=await activeRecording()
  if(replay && owner?.rideId===seed.id && owner.userId===seed.userId){ await drain(owner); await replayNative(owner) }
  const saved = await loadLocalRide(seed.id)
  if (!saved && seed.lifecycle !== 'ready') throw new Error('The saved ride could not be loaded.')
  const ride = saved ?? seed
  if (ride.userId !== seed.userId) throw new Error('This ride belongs to another account.')
  return ride
}
async function stopNative(rideId?: string, source = 'recorder_cleanup') {
  if (rideId) journalEvent(rideId, { at: Date.now(), kind: 'native_stop_requested', source })
  try {
    if (await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(RIDE_LOCATION_TASK)
    }
    if (rideId) journalEvent(rideId, { at: Date.now(), kind: 'native_stop_completed', source, success: true })
  } catch (error) {
    if (rideId) journalEvent(rideId, { at: Date.now(), kind: 'native_stop_failed', source, success: false })
    throw error
  }
}
async function clearRecorder(id: string) {
  const active = await activeRecording()
  const monitor = await readPausedMonitor()
  if (monitor && monitor.rideId !== id) return
  if (active && active.rideId !== id) return
  if(!active && !monitor && await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK))throw Error('An unidentified registered location request was preserved.')
  if(active){ await sealAndReplay(active); await receiptBridge()?.cycleBudfinish(id,active.acceptAfter) }
  await stopNative(id)
  await AsyncStorage.removeItem(ACTIVE_KEY)
  await clearPausedMonitor(id, 'recording_cleanup')
}

export async function requestBackgroundRidePermission(): Promise<void> {
  if (Platform.OS === 'web' || !(await TaskManager.isAvailableAsync())) {
    throw new Error('Use the installed Cycle Bud APK for background ride recording.')
  }
  const existingForeground = await Location.getForegroundPermissionsAsync()
  const foreground = existingForeground.status === 'granted' ? existingForeground : await Location.requestForegroundPermissionsAsync()
  if (foreground.status !== 'granted') throw new Error('Location permission is required to record a ride.')
  if (Platform.OS === 'android' && foreground.android?.accuracy === 'coarse') {
    throw new Error('Enable precise location for Cycle Bud in Android app permissions, then try again.')
  }
  const current = await Location.getBackgroundPermissionsAsync()
  if (current.status !== 'granted') {
    const accepted = await new Promise<boolean>(resolve => {
      Alert.alert('Record with the screen locked',
        'Cycle Bud uses location during an active ride, including when the screen is off. On the next screen choose Allow all the time. Pause or end the ride to stop recording.',
        [{ text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Continue', onPress: () => resolve(true) }],
        { cancelable: false })
    })
    if (!accepted) throw new Error('Background location permission was cancelled.')
    const background = await Location.requestBackgroundPermissionsAsync()
    if (background.status !== 'granted') throw new Error('Allow background location in app permissions before recording.')
  }
  if (!(await Location.hasServicesEnabledAsync())) throw new Error('Turn on the phone’s location service, then try again.')
}

export function startBackgroundRide(seed: LocalRide): Promise<LocalRide> {
  return exclusive(() => startRecording(seed))
}
async function startRecording(seed: LocalRide, recovery = false): Promise<LocalRide> {
    if (AppState.currentState !== 'active') throw new Error('Open Cycle Bud before starting recording.')
    let ride = await ownedRide(seed)
    const source = recovery ? 'registration_loss_recovery' : ride.lifecycle === 'ready' ? 'start_button_or_bike_selection' : ride.lifecycle === 'paused' ? 'resume_button' : 'restart_button'
    journalEvent(ride.id, { at: Date.now(), kind: 'start_requested', source, lifecycle: ride.lifecycle, pointCount: ride.points.length })
    if (!['ready', 'paused', 'active'].includes(ride.lifecycle)) throw new Error('This ride cannot start recording.')
    const active = await activeRecording()
    if (active && active.rideId !== ride.id) throw new Error('Pause or finish the other recording before starting this ride.')
    const other = (await listLocalRides()).find(item => item.id !== ride.id && (item.lifecycle === 'active' || (item.userId === ride.userId && item.lifecycle === 'paused')))
    if (other) throw new Error('Recover and finish the existing active or paused ride first.')
    if(ride.lifecycle==='active' && await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)) {
      if(active?.rideId!==ride.id || active.userId!==ride.userId)throw Error('Registered recorder ownership is uncertain. Existing request retained.')
      journalEvent(ride.id,{at:Date.now(),kind:'recovery_skipped',source:'already_registered_check_freshness'})
      return ride
    }
    if(ride.lifecycle==='active' && active){await sealAndReplay(active);await receiptBridge()?.cycleBudfinish(ride.id,active.acceptAfter);ride=(await loadLocalRide(ride.id))!}
    const bridge=receiptBridge() // Validate the installed module before changing the ride lifecycle.
    const priorMonitor=await readPausedMonitor()
    if(await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK) && (priorMonitor?.rideId!==ride.id || ride.lifecycle!=='paused'))throw Error('Another or unidentified location request is registered. Kept unchanged.')
    // Restart explicitly, even if Android retained a registration after stopping
    // the service. Never pretend a missing section of a recovered ride exists.
    await stopNative(ride.id, 'before_start_or_restart')
    await clearPausedMonitor(ride.id, 'resuming')
    const acceptAfter = Date.now()
    if (ride.lifecycle === 'ready') ride = await startRide(ride)
    else if (ride.lifecycle === 'paused') ride = await resumeRide(ride)
    else ride = await saveLocalRide({ ...ride, recordingBreaks: [...(ride.recordingBreaks ?? []), { pointIndex: ride.points.length, reason: 'restart' }] })
    try {
      await AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify({ rideId: ride.id, userId: ride.userId, acceptAfter }))
      await bridge?.cycleBudbegin(ride.id,acceptAfter)
      await Location.startLocationUpdatesAsync(RIDE_LOCATION_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        // Receive slow/stationary fixes too; timeInterval is a request, not a guarantee.
        distanceInterval: 0,
        timeInterval: 3000,
        deferredUpdatesDistance: 0,
        deferredUpdatesInterval: 0,
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.Fitness,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Cycle Bud ride session',
          notificationBody: 'Waiting for GPS evidence. Open Cycle Bud for saved points.',
          notificationColor: '#157A52',
          // Keep the foreground recorder alive when Android destroys the activity.
          killServiceOnDestroy: false
        }
      })
      await AsyncStorage.removeItem(errorKey(ride.id))
      journalEvent(ride.id, { at: acceptAfter, kind: 'interval_start', source, acceptAfter, lifecycle: ride.lifecycle, pointCount: ride.points.length, success: true })
      captureDiagnosticSnapshot(ride.id, RIDE_LOCATION_TASK, 'native_start_completed', true)
      notify()
      return ride
    } catch (error) {
      journalEvent(ride.id, { at: Date.now(), kind: 'start_failed', source: 'native_start_or_marker_failure', lifecycle: ride.lifecycle, pointCount: ride.points.length, success: false })
      // Fail closed: persist paused state before attempting native cleanup.
      const marker=await activeRecording()
      if(marker?.rideId===ride.id){await sealAndReplay(marker);ride=(await loadLocalRide(ride.id))!}
      await pauseRide(ride)
      await AsyncStorage.setItem(errorKey(ride.id), recordingErrorMessage(error))
      try { await clearRecorder(ride.id) } catch { /* Marker retained for retrying cleanup. */ }
      notify()
      throw error
    }
}


async function startPausedMonitoring(ride: LocalRide, source: string): Promise<void> {
  const monitor = await makePausedMonitor(ride)
  if (!monitor) return
  if (AppState.currentState !== 'active') {
    journalEvent(ride.id,{at:Date.now(),kind:'pause_reminder_monitor_start_failed',source:'foreground_required',success:false})
    return
  }
  try {
    const [services, foreground, background] = await Promise.all([Location.hasServicesEnabledAsync(),Location.getForegroundPermissionsAsync(),Location.getBackgroundPermissionsAsync()])
    if(!services||foreground.status!=='granted'||background.status!=='granted')throw new Error('Paused monitoring unavailable')
    await persistPausedMonitor(monitor)
    await Location.startLocationUpdatesAsync(RIDE_LOCATION_TASK, {
      accuracy:Location.Accuracy.High,timeInterval:10000,distanceInterval:0,
      deferredUpdatesInterval:0,deferredUpdatesDistance:0,pausesUpdatesAutomatically:false,
      foregroundService:{notificationTitle:'Cycle Bud ride paused',notificationBody:'Movement reminder monitoring. Ride points are not being recorded.',notificationColor:'#157A52',killServiceOnDestroy:false}
    })
    journalEvent(ride.id,{at:Date.now(),kind:source==='restoration'?'pause_reminder_monitor_recovered':'pause_reminder_monitor_started',source,episode:monitor.episode,success:true})
  } catch {
    try { await persistPausedMonitor({...monitor,phase:'unavailable'}) } catch {}
    journalEvent(ride.id,{at:Date.now(),kind:'pause_reminder_monitor_start_failed',source,success:false})
    // Marker stays for status/retry; never pretend registration implies fresh fixes.
  }
}
export function reconcilePausedReminder(seed: LocalRide): Promise<LocalRide> {
  return exclusive(async()=>{
    const ride=await ownedRide(seed)
    if(ride.lifecycle!=='paused')return ride
    const marker=await readPausedMonitor()
    const desired=await makePausedMonitor(ride)
    if(!desired){if(marker?.rideId===ride.id){await stopNative(ride.id,'reminder_disabled');await clearPausedMonitor(ride.id,'disabled')}return ride}
    const registered=await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)
    const changed=marker?.episode!==desired.episode || JSON.stringify(marker.config)!==JSON.stringify(desired.config)
    if(registered && marker?.episode===desired.episode && changed){
      await persistPausedMonitor({...marker,config:desired.config})
      return ride
    }
    if(!registered||changed){
      await stopNative(ride.id,'reminder_reconciliation')
      await startPausedMonitoring(ride,'restoration')
    }
    return ride
  })
}
const recoveryKey = (id: string) => `@cyclebud/recording/recovery/${id}/v1`
/** Foreground reconciliation only. A delayed fix alone NEVER triggers a restart. */
export function reconcileBackgroundRide(seed: LocalRide): Promise<LocalRide> {
  return exclusive(async () => {
    const ride = await ownedRide(seed)
    journalEvent(ride.id, { at: Date.now(), kind: 'reconcile', source: 'foreground_restore', lifecycle: ride.lifecycle, pointCount: ride.points.length })
    captureDiagnosticSnapshot(ride.id, RIDE_LOCATION_TASK, 'foreground_restore', true)
    if (ride.lifecycle !== 'active' || AppState.currentState !== 'active') return ride
    const marker = await activeRecording()
    if (marker && marker.rideId !== ride.id) throw new Error('Another ride owns the recording service.')
    const registered = await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)
    if(registered && marker?.rideId===ride.id){
      const native=await nativeHealth(marker)
      if(native?.owner==='absent')await receiptBridge()?.cycleBudbegin(ride.id,marker.acceptAfter)
      if(native?.owner==='sealed'){
        // Interrupted pause/finish: drain before leaving a recoverable paused ride.
        await sealAndReplay(marker)
        const recovered=await pauseRide((await loadLocalRide(ride.id))!)
        await clearRecorder(ride.id)
        journalEvent(ride.id,{at:Date.now(),kind:'interval_end',source:'sealed_interval_restore',success:true})
        return recovered
      }
      if(native?.owner==='other')throw Error('Native receipt owner differs. No location request was restarted.')
    }
    if (registered) {
      if(marker?.rideId!==ride.id)journalEvent(ride.id,{at:Date.now(),kind:'recovery_blocked',source:'registered_owner_unknown',success:false})
      return ride
    }
    const [services, foreground, background] = await Promise.all([
      Location.hasServicesEnabledAsync(), Location.getForegroundPermissionsAsync(), Location.getBackgroundPermissionsAsync()
    ])
    if (!services || foreground.status !== 'granted' || background.status !== 'granted' || foreground.android?.accuracy === 'coarse') {
      journalEvent(ride.id, { at: Date.now(), kind: 'recovery_blocked', source: 'permissions_or_services', success: false })
      return ride
    }
    const rawPrior = Number(await AsyncStorage.getItem(recoveryKey(ride.id)) ?? 0)
    const prior = Math.abs(rawPrior)
    // Persist cooldown across JS recreation. Require new GPS evidence before another automatic attempt.
    if (prior && (Date.now() - prior < 60000 || (rawPrior > 0 && (ride.points.at(-1)?.timestamp ?? 0) <= prior))) {
      journalEvent(ride.id, { at: Date.now(), kind: 'recovery_blocked', source: 'unconfirmed_attempt_or_cooldown', success: false })
      return ride
    }
    const at = Date.now()
    await AsyncStorage.setItem(recoveryKey(ride.id), String(at))
    journalEvent(ride.id, { at, kind: 'recovery_attempt', source: registered ? 'missing_owner_marker' : 'registration_lost', pointCount: ride.points.length })
    try {
      const restored = await startRecording(ride, true)
      journalEvent(ride.id, { at: Date.now(), kind: 'recovery_registered', source: 'awaiting_new_saved_fix', success: true })
      return restored
    } catch (error) {
      journalEvent(ride.id, { at: Date.now(), kind: 'recovery_failed', source: 'native_start', success: false })
      throw error
    }
  })
}
export function markRideInterruption(seed: LocalRide, kind: 'camera_interaction_started'|'camera_interaction_ended' = 'camera_interaction_started'): Promise<void> {
  return exclusive(async () => {
    const ride = await ownedRide(seed)
    journalEvent(ride.id, { at: Date.now(), kind, source: 'rider_manual_marker', lifecycle: ride.lifecycle, pointCount: ride.points.length })
    captureDiagnosticSnapshot(ride.id, RIDE_LOCATION_TASK, 'interruption_marker', true)
  })
}

export function pauseBackgroundRide(seed: LocalRide): Promise<LocalRide> {
  return exclusive(async () => {
    let ride = await ownedRide(seed)
    journalEvent(ride.id, { at: Date.now(), kind: 'pause_requested', source: 'pause_button', lifecycle: ride.lifecycle, pointCount: ride.points.length })
    if (ride.lifecycle === 'active') { const active=await activeRecording(); if(active?.rideId===ride.id)await sealAndReplay(active); ride=await pauseRide((await loadLocalRide(ride.id))!) }
    else if (ride.lifecycle !== 'paused') throw new Error('Only an active ride can be paused.')
    journalEvent(ride.id, { at: Date.parse(ride.pauseStartedAt ?? new Date().toISOString()), kind: 'interval_end', source: 'manual_pause', lifecycle: ride.lifecycle, pointCount: ride.points.length })
    // Persist first, so queued/late task callbacks cannot append after a pause.
    await clearRecorder(ride.id)
    await startPausedMonitoring(ride, 'manual_pause')
    captureDiagnosticSnapshot(ride.id, RIDE_LOCATION_TASK, 'pause_completed', true)
    notify()
    return ride
  })
}
export function endBackgroundRide(seed: LocalRide): Promise<LocalRide> {
  return exclusive(async () => {
    let ride = await ownedRide(seed)
    const endingAt = Date.now()
    journalEvent(ride.id, { at: endingAt, kind: 'end_requested', source: 'finish_button', lifecycle: ride.lifecycle, pointCount: ride.points.length })
    if (ride.lifecycle === 'active') journalEvent(ride.id, { at: endingAt, kind: 'interval_end', source: 'finish_button', lifecycle: ride.lifecycle, pointCount: ride.points.length })
    if(ride.lifecycle==='active'){const active=await activeRecording(); if(active?.rideId===ride.id)await sealAndReplay(active);ride=(await loadLocalRide(ride.id))!}
    if (ride.lifecycle === 'active' || ride.lifecycle === 'paused') ride = await beginRideEnding(ride)
    if (ride.lifecycle !== 'ending' && ride.lifecycle !== 'review') throw new Error('This ride cannot be ended.')
    await clearRecorder(ride.id)
    captureDiagnosticSnapshot(ride.id, RIDE_LOCATION_TASK, 'finish_completed', true)
    if (ride.lifecycle === 'ending') ride = await moveRideToReview(ride)
    notify()
    return ride
  })
}
export function saveBackgroundRide(seed: LocalRide): Promise<LocalRide> {
  return exclusive(async () => {
    const ride = await ownedRide(seed)
    await clearRecorder(ride.id)
    const saved = await saveRideLocally(ride)
    notify()
    return saved
  })
}
/** Serialized with GPS callbacks and all recording commands. Never deletes saved rides. */
export function discardBackgroundRide(seed: LocalRide): Promise<void> {
  return exclusive(async () => {
    let ride = await ownedRide(seed)
    if (ride.lifecycle === 'saved' || ride.syncState !== 'local') {
      throw new Error('Saved or synchronized rides cannot be discarded here.')
    }
    // Fail closed if native stop/storage fails: keep a recoverable paused ride.
    if (ride.lifecycle === 'active') { const active=await activeRecording(); if(active?.rideId===ride.id)await sealAndReplay(active); ride=await pauseRide((await loadLocalRide(ride.id))!) }
    await clearRecorder(ride.id)
    await discardLocalRide(ride.id)
    try { await AsyncStorage.removeItem(errorKey(ride.id)) } catch { /* Nonessential diagnostics cleanup. */ }
    notify()
  })
}
export async function readBackgroundRide(seed: LocalRide) {
    let ride = await ownedRide(seed,false)
    const active = await activeRecording()
    const registered = active?.rideId === ride.id && await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)
    let error = await AsyncStorage.getItem(errorKey(ride.id))
    let observation=null
    if(ride.lifecycle==='active' && active?.rideId===ride.id && active.userId===ride.userId){
      try{
        observation=await nativeHealth(active)
        if(observation){
          const state=observation.owner+':'+observation.serviceRunning+':'+observation.writeFailed, prior=nativeObservations.get(ride.id)
          if(!prior || prior.state!==state || Date.now()-prior.at>=60000){
            nativeObservations.set(ride.id,{at:Date.now(),state})
            journalEvent(ride.id,{at:Date.now(),kind:'native_health',source:'direct_local_observation',nativeState:observation.owner,nativeServiceObserved:observation.serviceRunning,nativeReceiptBacklog:observation.receiptBacklog,nativeStorageFailures:observation.failureCount,nativeLastFixAt:observation.lastNativeFixAt,nativeLastReceiptAt:observation.lastNativeReceiptAt})
          }
        }
        if(observation?.receiptBacklog){
          await exclusive(async()=>{
            const live=await activeRecording()
            if(live?.rideId===active.rideId && live.userId===active.userId && live.acceptAfter===active.acceptAfter)await replayNative(active)
          })
          ride=(await loadLocalRide(ride.id))??ride
        }
        if(observation?.writeFailed)error='Native GPS storage failure.'
        if(observation && observation.owner!=='open')error='Native recording interval needs reconciliation.'
      }catch{error='GPS storage or service state could not be verified.'}
    }
    if (ride.lifecycle === 'active') captureDiagnosticSnapshot(ride.id, RIDE_LOCATION_TASK, 'screen_read')
    const monitor=ride.lifecycle==='paused'?await readPausedMonitor():null
    const monitoring=monitor?.rideId===ride.id ? {phase:monitor.phase,lastReceivedAt:monitor.lastReceivedAt??null,registered:await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)} : null
    const checks = AppState.currentState === 'active' && ride.lifecycle === 'active' ? await Promise.allSettled([
      Location.hasServicesEnabledAsync(), Location.getForegroundPermissionsAsync(), Location.getBackgroundPermissionsAsync()
    ]) : null
    const servicesEnabled = checks?.[0]?.status === 'fulfilled' ? checks[0].value as boolean : null
    const permissionGranted = checks?.[1]?.status === 'fulfilled' && checks?.[2]?.status === 'fulfilled'
      ? (checks[1].value as Location.LocationPermissionResponse).status === 'granted' && (checks[2].value as Location.LocationPermissionResponse).status === 'granted' : null
    const recovering = active?.rideId===ride.id && Number(await AsyncStorage.getItem(recoveryKey(ride.id))??0)>0
    return { ride, monitoring, recovering, serviceRunning:observation?.serviceRunning??null, registered: Boolean(registered), error, servicesEnabled, permissionGranted, acceptAfter: active?.rideId === ride.id ? active.acceptAfter : null }
}
export function stopRecordingForSignOut(): Promise<void> {
  return exclusive(async () => {
    const active = await activeRecording()
    if (active) {
      const ride = await loadLocalRide(active.rideId)
      if (ride?.lifecycle === 'active') { await drain(active); await sealAndReplay(active); await pauseRide((await loadLocalRide(active.rideId))!) }
      await receiptBridge()?.cycleBudfinish(active.rideId,active.acceptAfter)
      if (ride) journalEvent(ride.id, { at: Date.now(), kind: 'interval_end', source: 'sign_out', pointCount: ride.points.length, lifecycle: ride.lifecycle })
    }
    const monitor=await readPausedMonitor()
    await stopNative(active?.rideId ?? monitor?.rideId, 'sign_out')
    if(monitor)await clearPausedMonitor(monitor.rideId,'sign_out')
    await AsyncStorage.removeItem(ACTIVE_KEY)
    notify()
  })
}

// Must be registered at module scope; Android may load this without any screen.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(RIDE_LOCATION_TASK, async ({ data, error }) => {
  const receivedAt = Date.now()
  const depthAtReceipt=outstanding
  const deliveryAppState = AppState.currentState
  await exclusive(async () => {
    const processingStartedAt = Date.now()
    const active = await activeRecording()
    if (!active) {
      const monitor=await readPausedMonitor()
      if(!monitor)return
      const ride=await loadLocalRide(monitor.rideId)
      if(!ride||ride.userId!==monitor.userId||ride.lifecycle!=='paused'||`${ride.id}:${ride.pauseStartedAt}`!==monitor.episode)return
      if(error){journalEvent(ride.id,{at:receivedAt,kind:'pause_reminder_monitor_error',source:'location_task',success:false});return}
      try {
        await consumePausedLocations(monitor,(data?.locations??[]).map(location=>({latitude:location.coords.latitude,longitude:location.coords.longitude,timestamp:location.timestamp,accuracyM:location.coords.accuracy,speedMps:location.coords.speed})),receivedAt)
      } catch {journalEvent(ride.id,{at:receivedAt,kind:'pause_reminder_monitor_error',source:'persistence_or_processing',success:false})}
      notify();return
    }
    let saveStartedAt: number | undefined
    let delivered = 0, accepted = 0
    let newestFixAt: number | null = null, oldestFixAt: number | null = null, accuracyM: number | null = null
    let success = false
    try {
      if (error) throw error
      if (!data?.locations?.length) return
      let ride = await loadLocalRide(active.rideId)
      if (!ride || ride.userId !== active.userId || ride.lifecycle !== 'active') return
      const points = data.locations.map(location => ({
        latitude: location.coords.latitude, longitude: location.coords.longitude,
        timestamp: location.timestamp, accuracyM: location.coords.accuracy,
        altitudeM: location.coords.altitude, altitudeAccuracyM: location.coords.altitudeAccuracy, speedMps: location.coords.speed
      }))
      delivered = points.length
      newestFixAt = newestTimestamp(points)
      const timestamps = points.map(p => p.timestamp).filter(Number.isFinite)
      oldestFixAt = timestamps.length ? Math.min(...timestamps) : null
      accuracyM = points.find(p => p.timestamp === newestFixAt)?.accuracyM ?? null
      saveStartedAt = Date.now()
      const fallback=data.locations.filter(l=>(l as Location.LocationObject & {cycleBudUnspooled?:boolean}).cycleBudUnspooled)
      const native=await replayNative(active)
      if(native){
        accuracyM=null;accepted=native.accepted;delivered=native.delivered;newestFixAt=native.newest;oldestFixAt=native.oldest
        ride=(await loadLocalRide(active.rideId))!
        if(fallback.length){
          const missed=points.filter((_,i)=>fallback.includes(data.locations[i]!))
          await stage(active,ride.inboxCursor??0,missed,receivedAt,deliveryAppState)
          const retried=await drain(active)
          if(retried){ride=retried.ride;accepted+=retried.accepted;delivered+=missed.length}
          journalEvent(ride.id,{at:receivedAt,kind:'native_receipt_fallback',source:'storage_failure',delivered:missed.length,accepted:retried?.accepted??0,success:!!retried})
        }
      }else{
        await stage(active,ride.inboxCursor??0,points,receivedAt,deliveryAppState)
        const committed=await drain(active)
        if(!committed)throw Error('Recording inbox was not committed.')
        ride=committed.ride; accepted=committed.accepted
      }
      success = true
      if (accepted > 0) {
        try { await AsyncStorage.removeItem(errorKey(active.rideId)) } catch { /* Checkpoint already saved. */ }
        const attempt = Number(await AsyncStorage.getItem(recoveryKey(active.rideId)) ?? 0)
        if (attempt > 0 && (ride.points.at(-1)?.timestamp ?? 0) > attempt && Math.abs(Date.now()-(ride.points.at(-1)?.timestamp??0))<5000) {
          journalEvent(active.rideId, { at: Date.now(), kind: 'recovery_fix_saved', source: 'location_task', pointCount: ride.points.length, success: true })
          // Keep timestamp for the 60-second cooldown; flag confirmation independently.
          await AsyncStorage.setItem(recoveryKey(active.rideId), String(-attempt))
        }
      }
    } catch (failure) {
      journalEvent(active.rideId, { at: Date.now(), kind: 'checkpoint_failed', source: 'location_task', success: false })
      try { await AsyncStorage.setItem(errorKey(active.rideId), recordingErrorMessage(failure)) } catch { /* Journal remains best effort if SQLite is full. */ }
    } finally {
      const savedAt = Date.now()
      journalEvent(active.rideId, { at: receivedAt, kind: 'delivery', source: 'location_task', appState: deliveryAppState,
        receivedAt, processingStartedAt, saveStartedAt, savedAt: success ? savedAt : undefined,
        queueWaitMs: Math.max(0, processingStartedAt - receivedAt),
        processingMs: Math.max(0, (saveStartedAt ?? savedAt) - processingStartedAt),
        saveMs: saveStartedAt === undefined ? undefined : Math.max(0, savedAt - saveStartedAt),
        totalMs: Math.max(0, savedAt - receivedAt), queueDepth:depthAtReceipt, delivered, accepted, newestFixAt, oldestFixAt,
        fixAgeMs: newestFixAt === null ? null : Math.max(0, receivedAt - newestFixAt), accuracyM, success })
      captureDiagnosticSnapshot(active.rideId, RIDE_LOCATION_TASK, 'gps_delivery')
      notify()
    }
  })
})

// Lifecycle observations are evidence, not a background heartbeat guarantee.
AppState.addEventListener?.('change', state => {
  void activeRecording().then(active => {
    if (!active) return
    journalEvent(active.rideId, { at: Date.now(), kind: state==='active'?'app_returned_foreground':state==='background'?'app_entered_background':'app_state', source: 'app_state_listener', appState: state })
    captureDiagnosticSnapshot(active.rideId, RIDE_LOCATION_TASK, `app_state_${state}`, true)
  }).catch(() => undefined)
})
Network.addNetworkStateListener?.(state => {
  const at = Date.now()
  void activeRecording().then(active => {
    if (active) journalEvent(active.rideId, { at, kind: 'network_observed', source: 'network_listener',
      networkType: state.type, networkConnected: state.isConnected, internetReachable: state.isInternetReachable })
  }).catch(() => undefined)
})
