// Native staging owns Android receipt order. Expo still owns the one location request.
// No second subscriber; JS Job callbacks wake the consumer, they are not counted again.
import { Platform } from 'react-native'
import type { Owner } from './rideInbox'
import { loadLocalRide, saveLocalRide } from '../rides/localRideStore'
import { appendRidePointsInMemory } from '../rides/rideController'
import { addDelivery,newestTimestamp } from '../../domain/rides/recordingDiagnostics'
import type { RidePoint } from '../../domain/rides/types'
import { journalEvent } from './rideDiagnosticJournal'
type Bridge={
  cycleBudstatus(id:string,epoch:number):Promise<string>;cycleBudbegin(id:string,epoch:number):Promise<void>;cycleBudseal(id:string,epoch:number):Promise<void>;cycleBudfinish(id:string,epoch:number):Promise<void>
  cycleBudnext(id:string,epoch:number):Promise<string|null>;cycleBudack(id:string,epoch:number,seq:number):Promise<void>
}
export function receiptBridge():Bridge|null {
  if(Platform.OS!=='android')return null
  const core=require('expo-modules-core') as {requireOptionalNativeModule:(key:string)=>Bridge|null}
  const bridge=core.requireOptionalNativeModule('ExpoLocation')
  if(!bridge)throw Error('Android location module unavailable. Install the Cycle Bud Android preview.')
  const methods: (keyof Bridge)[]=['cycleBudbegin','cycleBudnext','cycleBudack','cycleBudseal','cycleBudfinish','cycleBudstatus']
  if(methods.every(key=>typeof bridge[key]!=='function'))return null // standard Expo task persists via the existing JS inbox
  if(!methods.every(key=>typeof bridge[key]==='function'))throw Error('Incomplete GPS receipt module. Install a matching Android build; existing receipts are retained.')
  return bridge
}
export async function replayNative(owner:Owner, all=false){
  const native=receiptBridge();if(!native)return null
  let savedCount=0, delivered=0, newest:number|null=null, oldest:number|null=null
  // On callbacks drain a bounded page so Pause and Finish cannot starve.
  // At a lifecycle boundary seal the native owner before draining to empty.
  let previousSequence=-1
  for(let i=0;all||i<32;i++){
    const raw=await native.cycleBudnext(owner.rideId,owner.acceptAfter)
    if(raw==null)break
    const row=JSON.parse(raw) as {seq:number;received:number;points:RidePoint[]}
    if(!Number.isSafeInteger(row.seq)||row.seq<=previousSequence)throw Error('GPS receipt queue did not advance; retained for retry.')
    previousSequence=row.seq
    const ride=await loadLocalRide(owner.rideId)
    if(!ride || ride.userId!==owner.userId)throw Error('Native receipt owner unavailable; receipt retained.')
    if(row.seq>(ride.nativeCursor??0)){
      if(ride.lifecycle!=='active')throw Error('Pending receipt belongs to an inactive ride; retained for recovery.')
      const result=appendRidePointsInMemory(ride,row.points,owner.acceptAfter)
      const ts=newestTimestamp(row.points), times=row.points.map(p=>p.timestamp).filter(Number.isFinite)
      const first=times.length?Math.min(...times):null
      const diag=addDelivery(ride.recordingDiagnostics,{receivedAt:row.received,appState:'native',delivered:row.points.length,accepted:result.accepted,beforeSession:result.beforeSession,invalid:result.invalid,duplicate:result.duplicate,outOfOrder:result.outOfOrder,duplicateOrOlder:result.duplicateOrOlder,oldestFixAt:first,newestFixAt:ts,newestFixDelayMs:ts===null?null:Math.max(0,row.received-ts)})
      const saved=await saveLocalRide({...result.ride,nativeCursor:row.seq,recordingDiagnostics:diag})
      const completed=Date.now()
      journalEvent(ride.id,{at:completed,kind:'native_receipt_checkpoint',source:'sqlite_to_ride_store',receivedAt:row.received,savedAt:completed,delivered:row.points.length,accepted:result.accepted,oldestFixAt:first,newestFixAt:ts,pointCount:saved.points.length,success:true})
      savedCount+=result.accepted;delivered+=row.points.length
      if(ts!==null)newest=Math.max(newest??ts,ts)
      if(first!==null)oldest=Math.min(oldest??first,first)
    }
    await native.cycleBudack(owner.rideId,owner.acceptAfter,row.seq)
  }
  return {accepted:savedCount,delivered,newest,oldest}
}
export async function sealAndReplay(owner:Owner) {
  const native=receiptBridge()
  if(!native)return
  await native.cycleBudseal(owner.rideId,owner.acceptAfter)
  await replayNative(owner,true)
}

export async function nativeHealth(o:Owner) {
  const native=receiptBridge()
  if(!native)return null
  return JSON.parse(await native.cycleBudstatus(o.rideId,o.acceptAfter)) as {owner:'absent'|'sealed'|'open'|'other'; serviceRunning:boolean;receiptBacklog:number;writeFailed:boolean;failureCount:number;lastNativeFixAt:number;lastNativeReceiptAt:number}
}
