import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppState } from 'react-native'
import * as Location from 'expo-location'
import type { LocalRide } from '../../../domain/rides/types'
import { createRideId } from '../../../domain/rides/id'
import { loadLocalRide,saveLocalRide,listLocalRides,isRideDiscarded,discardLocalRide } from '../../rides/localRideStore'
import { saveRideLocally } from '../../rides/rideController'
import { projectPage,type Projection } from './projection'
import { bounded,execute,parseSnapshot,CommandNotDispatched,type NativeEngine,type Command,type CommandAction } from './contract'
export interface Engine extends NativeEngine { projection(id:string,after:number):Promise<string>; discard(id:string):Promise<void> }
const PENDING='@cyclebud/kotlin/pending/v1'
const listeners=new Set<()=>void>()
let queue:Promise<unknown>=Promise.resolve()
function exclusive<T>(work:()=>Promise<T>):Promise<T>{const result=queue.then(work);queue=result.catch(()=>undefined);return result}
export function engine():Engine {
  const core=require('expo-modules-core') as {requireOptionalNativeModule:(name:string)=>Engine|null}
  const value=core.requireOptionalNativeModule('CycleBudNativeRide')
  if(!value||typeof value.projection!=='function')throw Error('Install the Kotlin integration APK. Recording was not switched to another engine.')
  return value
}
export function subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener)}}
function notify(){for(const l of listeners)l()}
async function owned(seed:LocalRide){
  if(await isRideDiscarded(seed.id))throw Error('This ride has been discarded.')
  const saved=await loadLocalRide(seed.id)
  if(saved&&saved.userId!==seed.userId)throw Error('This ride belongs to another account.')
  if(!saved&&seed.lifecycle!=='ready')throw Error('Local ride metadata unavailable; native evidence retained.')
  return saved??seed
}
async function pending():Promise<(Command&{userId:string})|null>{const raw=await AsyncStorage.getItem(PENDING);return raw?JSON.parse(raw):null}
async function importPoints(seed:LocalRide,all=false){
  let ride=await owned(seed)
  if(ride.recordingEngine!=='kotlin_v1'||ride.lifecycle==='saved')return ride
  for(let i=0;i<(all?10000:4);i++){
    const page=JSON.parse(await bounded(engine().projection(ride.id,ride.kotlinCursor??0))) as Projection
    if(!page.session)return ride
    const next=projectPage(ride,page)
    ride=await saveLocalRide(next) // cursor and points are one existing atomic payload write
    if((ride.kotlinCursor??0)===page.session.persistedPoints)return ride
    if(!page.points.length)throw Error('Native projection did not advance; all source rows retained.')
  }
  if(all)throw Error('Native backlog remains. Retry completion; ride has not been marked saved.')
  return ride
}
async function issue(ride:LocalRide,action:CommandAction){
  const old=await pending()
  if(old&&(old.rideId!==ride.id||old.userId!==ride.userId))throw Error('An unconfirmed command belongs to another ride. Recover it first.')
  const command=old??{id:createRideId(),rideId:ride.id,userId:ride.userId,action}
  // Finish the same durable command before a different lifecycle action.
  if(old&&old.action!==action){await issue(ride,old.action);return issue(await importPoints(ride,true),action)}
  await AsyncStorage.setItem(PENDING,JSON.stringify(command))
  try {await execute(engine(),command);await AsyncStorage.removeItem(PENDING)}
  catch(error){
    if(error instanceof CommandNotDispatched)await AsyncStorage.removeItem(PENDING)
    else {
      // A committed command may have failed service attachment/removal. Keep its ID for retry.
      // End/Pause can supersede a failed committed start on a subsequent explicit action.
      const state=await bounded(engine().snapshot(command.id),5000).then(parseSnapshot).catch(()=>null)
      if(state?.commandCommitted&&state.commandOutcome?.startsWith('ERROR:')&&['start','resume','recover'].includes(command.action))await AsyncStorage.removeItem(PENDING)
    }
    throw error
  }
}
// Owner-scoped receipt survives native cleanup failure and process recreation.
const CLEANUP='@cyclebud/kotlin/discard-cleanup/v1/'
export async function hasPendingDiscard(seed:LocalRide){return await AsyncStorage.getItem(CLEANUP+seed.userId+'/'+seed.id)===seed.id}
async function finishDiscard(userId:string,id:string){
 const key=CLEANUP+userId+'/'+id
 if(await AsyncStorage.getItem(key)!==id)throw Error('Discard cleanup ownership could not be verified.')
 const page=JSON.parse(await bounded(engine().projection(id,0))) as Projection
 if(page.session&&page.session.state!=='ENDED')throw Error('Native ride must be ended before cleanup.')
 await discardLocalRide(id)
 await bounded(engine().discard(id))
 await AsyncStorage.removeItem(key)
 notify()
}
export function start(seed:LocalRide){return exclusive(async()=>{
  if(AppState.currentState!=='active')throw Error('Open Cycle Bud before starting or resuming.')
  engine()
  const cleanupKeys=await AsyncStorage.getAllKeys()
  for(const key of cleanupKeys.filter(k=>k.startsWith(CLEANUP+seed.userId+'/')))await finishDiscard(seed.userId,key.slice((CLEANUP+seed.userId+'/').length))
  let ride=await owned(seed)
  if(await Location.hasStartedLocationUpdatesAsync('cyclebud-ride-location-v1'))throw Error('The previous Expo recorder or paused monitor still owns location. Finish that ride before switching engines.')
  const other=(await listLocalRides()).find(r=>r.id!==ride.id&&['active','paused','ending','review'].includes(r.lifecycle))
  if(other)throw Error('Recover and finish the existing ride before starting a Kotlin ride.')
  const snapshot=parseSnapshot(await bounded(engine().snapshot(null)))
  if(snapshot.session&&snapshot.session.state!=='ENDED'&&snapshot.session.id!==ride.id)throw Error('Another native ride is unfinished. Its evidence has been retained.')
  if(ride.recordingEngine!=='kotlin_v1'){
    if(ride.lifecycle!=='ready')throw Error('An existing Expo ride cannot be migrated mid-ride.')
    // Recoverable metadata precedes native dispatch, even if JS dies immediately afterwards.
    ride=await saveLocalRide({...ride,recordingEngine:'kotlin_v1',kotlinCursor:0,kotlinInterval:1,lifecycle:'paused',pauseStartedAt:null})
  }
  const page=JSON.parse(await bounded(engine().projection(ride.id,ride.kotlinCursor??0))) as Projection
  if(page.session?.state==='ENDED')throw Error('This ride has ended. Start a new ride.')
  await issue(ride,!page.session?'start':page.session.state==='PAUSED'?'resume':'recover')
  ride=await importPoints(ride,true);notify();return ride
})}
export function pause(seed:LocalRide){return exclusive(async()=>{
  let ride=await owned(seed);await issue(ride,'pause');ride=await importPoints(ride,true);notify();return ride
})}
export function end(seed:LocalRide){return exclusive(async()=>{
  let ride=await owned(seed)
  const unconfirmed=await pending();if(unconfirmed?.rideId===ride.id)await issue(ride,unconfirmed.action)
  const page=JSON.parse(await bounded(engine().projection(ride.id,ride.kotlinCursor??0))) as Projection
  if(!page.session)throw Error('Native session was never started. Use Discard to remove this empty attempt.')
  await issue(ride,'end');ride=await importPoints(ride,true);notify();return ride
})}
export function save(seed:LocalRide){return exclusive(async()=>{
  const metadata=await owned(seed),unconfirmed=await pending();if(unconfirmed?.rideId===metadata.id)await issue(metadata,unconfirmed.action)
  const ride=await importPoints(seed,true), page=JSON.parse(await bounded(engine().projection(ride.id,ride.kotlinCursor??0))) as Projection
  if(page.session?.state!=='ENDED'||page.session.persistedPoints!==ride.kotlinCursor)throw Error('Finish recording and import every saved point before saving for sync.')
  const result=ride.lifecycle==='saved'?ride:await saveRideLocally(ride);notify();return result
})}
export function discard(seed:LocalRide){return exclusive(async()=>{
  const cleanupKey=CLEANUP+seed.userId+'/'+seed.id
  if(await AsyncStorage.getItem(cleanupKey)===seed.id)return finishDiscard(seed.userId,seed.id)
  const ride=await owned(seed)
  if(ride.lifecycle==='saved'||ride.syncState!=='local')throw Error('Saved/synchronized rides cannot be discarded here.')
  const unconfirmed=await pending()
  if(unconfirmed&&(unconfirmed.rideId!==ride.id||unconfirmed.userId!==ride.userId))throw Error('An unconfirmed command belongs to another ride.')
  // Explicit discard needs no point import. Retry the terminal command directly
  // if the projection cache cannot accept another write.
  try {
    if(unconfirmed)await issue(ride,unconfirmed.action)
    const page=JSON.parse(await bounded(engine().projection(ride.id,ride.kotlinCursor??0))) as Projection
    if(page.session&&page.session.state!=='ENDED')await issue(ride,'end')
    await AsyncStorage.setItem(cleanupKey,ride.id)
  } catch(error) {
    if(!/SQLITE_FULL|database or disk is full/i.test(String(error)))throw error
    // Do not import the pending points or persist a new JS command before stopping.
    const latest=await pending()
    await execute(engine(),{id:latest?.action==='end'?latest.id:createRideId(),rideId:ride.id,action:'end'})
    // Only after native stop succeeds, free this ride's projection to make room for the receipt.
    await discardLocalRide(ride.id,true)
    if(latest)await AsyncStorage.removeItem(PENDING)
    await AsyncStorage.setItem(cleanupKey,ride.id)
  }
  await finishDiscard(ride.userId,ride.id)
})}
export function reconcile(seed:LocalRide){return exclusive(async()=>{
  let ride=await owned(seed)
  const command=await pending()
  if(command?.rideId===ride.id&&command.userId===ride.userId&&AppState.currentState==='active')await issue(ride,command.action)
  ride=await importPoints(ride,true)
  // No stale-fix driven restart. Recovery only when the native request is demonstrably absent.
  const state=parseSnapshot(await bounded(engine().snapshot(null)))
  if(ride.lifecycle==='active'&&state.session?.id===ride.id&&!state.serviceRunning&&!state.requestRegistered&&AppState.currentState==='active'){
    await issue(ride,'recover');ride=await importPoints(ride,true)
  }
  notify();return ride
})}
export function read(seed:LocalRide){return exclusive(async()=>{
  const ride=await importPoints(seed)
  const snapshot=parseSnapshot(await bounded(engine().snapshot(null)))
  const same=snapshot.session?.id===ride.id
  const checks=await Promise.allSettled([Location.hasServicesEnabledAsync(),Location.getForegroundPermissionsAsync()])
  const command=await pending()
  if(command?.rideId===ride.id){const status=parseSnapshot(await bounded(engine().snapshot(command.id)));if(status.commandCommitted&&status.commandOutcome==='APPLIED')await AsyncStorage.removeItem(PENDING)}
  return {ride,monitoring:ride.lifecycle==='paused'?{phase:'unavailable',lastReceivedAt:null,registered:false}:null,recovering:!!(await pending()),
    serviceRunning:same?snapshot.serviceRunning:false,registered:same&&snapshot.requestRegistered,
    error:same?(snapshot.lastError|| (snapshot.storageFailed?'Native GPS storage failure.':null)):ride.lifecycle==='active'?'Native session unavailable.':null,
    servicesEnabled:checks[0]?.status==='fulfilled'?checks[0].value:null,
    permissionGranted:checks[1]?.status==='fulfilled'?checks[1].value.status==='granted'&&checks[1].value.android?.accuracy!=='coarse':null,
    acceptAfter:same?(snapshot.session as unknown as {acceptAfter:number}).acceptAfter:null}
})}
export function signOut(){return exclusive(async()=>{
  const unconfirmed=await pending()
  if(unconfirmed){
    const metadata=await loadLocalRide(unconfirmed.rideId)
    if(!metadata||metadata.userId!==unconfirmed.userId)throw Error('Unconfirmed recorder owner unavailable. Sign out stopped to preserve the ride.')
    await issue(metadata,unconfirmed.action)
  }
  const state=parseSnapshot(await bounded(engine().snapshot(null)))
  if(!state.session||state.session.state==='ENDED')return
  const ride=await loadLocalRide(state.session.id)
  if(!ride||ride.recordingEngine!=='kotlin_v1')throw Error('Native ride metadata unavailable. Sign out stopped to preserve its owner.')
  await issue(ride,'pause');await importPoints(ride,true);notify()
})}
export async function mark(seed:LocalRide,kind:string){const ride=await owned(seed);await bounded(engine().mark(ride.id,kind==='camera_interaction_ended'?'camera_test_end':'camera_test_start'))}
export async function report(seed:LocalRide){
  const ride=await owned(seed)
  const evidence=JSON.parse(await bounded(engine().evidence(ride.id)))
  const events:unknown[]=[];let cursor=0,more=false
  for(let i=0;i<100;i++){const rows=JSON.parse(await bounded(engine().events(ride.id,cursor))) as {id:number}[];events.push(...rows);more=rows.length===200;if(!more)break;const next=rows.at(-1)!.id;if(next<=cursor)throw Error('Native event cursor did not advance.');cursor=next}
  return {engine:'kotlin_v1',evidence,events,truncated:more,projectedPoints:ride.kotlinCursor??0}
}

/** Explicit cleanup of a terminal zero-point ride only; never infer native emptiness from JS. */
export function removeEmptySaved(seed:LocalRide){return exclusive(async()=>{
 const ride=await owned(seed)
 if(ride.lifecycle!=='saved'||ride.syncState==='synced'||ride.syncState==='syncing'||ride.syncedAt||ride.points.length)throw Error('Only an unsynced empty saved ride can be removed.')
 if(await pending())throw Error('Resolve the unconfirmed recording command before cleanup.')
 const page=JSON.parse(await bounded(engine().projection(ride.id,0))) as Projection
 if(!page.session||page.session.state!=='ENDED'||page.session.persistedPoints!==0||page.points.length)throw Error('Native storage is not confirmed empty and ended. Open the ride to recover its points.')
 await discardLocalRide(ride.id)
 // Tombstone remains if native cleanup fails, preventing resurrection.
 await bounded(engine().discard(ride.id));notify()
})}
