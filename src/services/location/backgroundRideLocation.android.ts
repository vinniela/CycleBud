// Android ownership router: new rides use Kotlin; unfinished legacy rides keep Expo.
// Defining the old TaskManager callback does not start a location subscription.
import type { LocalRide } from '../../domain/rides/types'
import { loadLocalRide } from '../rides/localRideStore'
import * as legacy from './expoRideLocation'
import * as native from './kotlin/adapter'
export const RIDE_LOCATION_TASK=legacy.RIDE_LOCATION_TASK
export const recordingErrorMessage=legacy.recordingErrorMessage
export const requestBackgroundRidePermission=legacy.requestBackgroundRidePermission
async function current(seed:LocalRide){const r=await loadLocalRide(seed.id);if(r&&r.userId!==seed.userId)throw Error('Ride belongs to another account.');return r??seed}
export function subscribeToRideRecording(listener:()=>void){const a=legacy.subscribeToRideRecording(listener),b=native.subscribe(listener);return ()=>{a();b()}}
export async function startBackgroundRide(seed:LocalRide){
 const r=await current(seed)
 if(r.recordingEngine==='kotlin_v1'||r.lifecycle==='ready')return native.start(r)
 const state=JSON.parse(await native.engine().snapshot(null))
 if(state.session&&state.session.state!=='ENDED')throw Error('Finish the native ride before resuming an older Expo ride.')
 return legacy.startBackgroundRide(r)
}
export async function pauseBackgroundRide(seed:LocalRide){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.pause(r):legacy.pauseBackgroundRide(r)}
export async function endBackgroundRide(seed:LocalRide){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.end(r):legacy.endBackgroundRide(r)}
export async function saveBackgroundRide(seed:LocalRide){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.save(r):legacy.saveBackgroundRide(r)}
export async function discardBackgroundRide(seed:LocalRide){if(await native.hasPendingDiscard(seed))return native.discard(seed);const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.discard(r):legacy.discardBackgroundRide(r)}
export async function readBackgroundRide(seed:LocalRide){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.read(r):legacy.readBackgroundRide(r)}
export async function reconcileBackgroundRide(seed:LocalRide){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.reconcile(r):legacy.reconcileBackgroundRide(r)}
export async function reconcilePausedReminder(seed:LocalRide){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.reconcile(r):legacy.reconcilePausedReminder(r)}
export async function markRideInterruption(seed:LocalRide,kind:'camera_interaction_started'|'camera_interaction_ended'='camera_interaction_started'){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.mark(r,kind):legacy.markRideInterruption(r,kind)}
export async function stopRecordingForSignOut(){await native.signOut();await legacy.stopRecordingForSignOut()}
export async function nativeRecordingReport(seed:LocalRide){const r=await current(seed);return r.recordingEngine==='kotlin_v1'?native.report(r):null}

export async function removeEmptyNativeRide(seed:LocalRide){return native.removeEmptySaved(seed)}
