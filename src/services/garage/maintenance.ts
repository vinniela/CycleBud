import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
import { createRideId } from '../../domain/rides/id'
import type { Json } from '../supabase/database.types'

export const MAINTENANCE_STATUSES=['planned','in_progress','completed','partial','stopped','follow_up'] as const
export type MaintenanceStatus=typeof MAINTENANCE_STATUSES[number]
export type MaintenanceRecord={id:string;bikeId:string;componentId:string|null;title:string;status:MaintenanceStatus;performedOn:string;dueOn:string;reason:string;workDone:string;findings:string;parts:string;cost:string;notes:string;updatedAt:string}
type Pending={mutationId:string;record:MaintenanceRecord}
export type MaintenanceEntry={reviewBackup?:{local:MaintenanceRecord;online:MaintenanceRecord};record:MaintenanceRecord;revision:number;pending:Pending[];error:string|null}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const key=(u:string,b:string)=>`@cyclebud/maintenance/v1/${u}/${b}`
let writes:Promise<unknown>=Promise.resolve()
function serial<T>(fn:()=>Promise<T>):Promise<T>{const next=writes.then(fn);writes=next.catch(()=>undefined);return next}
function dateValid(value:string):boolean{if(!value)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value}
export function validateRecord(r:MaintenanceRecord,bikeId:string):void {
 const amount=r.cost.trim()===''?null:Number(r.cost)
 if(!uuid.test(r.id)||r.bikeId!==bikeId||!uuid.test(bikeId)||(r.componentId!==null&&!uuid.test(r.componentId))||!r.title.trim()||r.title.length>120||!MAINTENANCE_STATUSES.includes(r.status)||
 !dateValid(r.performedOn)||!dateValid(r.dueOn)||[r.reason,r.workDone,r.findings,r.parts,r.notes].some(x=>typeof x!=='string'||x.length>2000)||
 (amount!==null&&(!Number.isFinite(amount)||amount<0||amount>=1000000000))||!Number.isFinite(Date.parse(r.updatedAt)))throw Error('Check the title, dates, cost and field lengths.')
}
async function read(userId:string,bikeId:string):Promise<MaintenanceEntry[]> {
 const raw=await AsyncStorage.getItem(key(userId,bikeId));if(!raw)return []
 try{
  const parsed:unknown=JSON.parse(raw);if(!Array.isArray(parsed))throw Error('invalid')
  const entries=parsed as MaintenanceEntry[]
  for(const e of entries){validateRecord(e.record,bikeId);if(!Number.isSafeInteger(e.revision)||e.revision<0||!Array.isArray(e.pending)||(e.error!==null&&typeof e.error!=='string'))throw Error('invalid')
   for(const p of e.pending){if(!uuid.test(p.mutationId))throw Error('invalid');validateRecord(p.record,bikeId);if(p.record.id!==e.record.id)throw Error('invalid')}
  }
  if(new Set(entries.map(e=>e.record.id)).size!==entries.length)throw Error('invalid')
  return entries
 }catch{throw Error('Saved maintenance data could not be read. It was kept unchanged; do not overwrite it.')}
}
async function write(u:string,b:string,rows:MaintenanceEntry[]):Promise<void>{await AsyncStorage.setItem(key(u,b),JSON.stringify(rows))}
export const listMaintenance=(u:string,b:string)=>serial(()=>read(u,b))
export function saveMaintenance(u:string,r:MaintenanceRecord):Promise<void>{return serial(async()=>{
 validateRecord(r,r.bikeId);const rows=await read(u,r.bikeId),old=rows.find(e=>e.record.id===r.id)
 const copy={...r,title:r.title.trim(),updatedAt:new Date().toISOString()}
 const next:MaintenanceEntry={record:copy,revision:old?.revision??0,pending:[...(old?.pending??[]),{mutationId:createRideId(),record:copy}],error:null}
 await write(u,r.bikeId,[next,...rows.filter(e=>e.record.id!==r.id)])
})}
function wire(r:MaintenanceRecord):Json{return {id:r.id,bike_id:r.bikeId,component_id:r.componentId,title:r.title,status:r.status,performed_on:r.performedOn||null,due_on:r.dueOn||null,reason:r.reason||null,work_done:r.workDone||null,findings:r.findings||null,parts:r.parts||null,cost_kes:r.cost.trim()===''?null:Number(r.cost),notes:r.notes||null}}
export function syncMaintenance(u:string,b:string):Promise<{synced:number;failed:number;remaining:number}>{return serial(async()=>{
 let rows=await read(u,b),synced=0,failed=0
 if(rows.some(e=>e.pending.length)&&await confirmedOffline())return {synced:0,failed:0,remaining:rows.reduce((n,e)=>n+e.pending.length,0)}
 const deadline=new NetworkDeadline(12000)
 for(const original of rows){
  let entry=rows.find(e=>e.record.id===original.record.id);if(!entry)continue
  while(entry.pending.length){const op=entry.pending[0];if(!op)break
   try{
    const result=await deadline.run(signal=>supabase.rpc('save_garage_maintenance',{p_record:wire(op.record),p_expected_revision:entry!.revision,p_mutation_id:op.mutationId}).abortSignal(signal))
    if(result.error)throw result.error
    const data=result.data as {id?:unknown;revision?:unknown}|null
    if(!data||data.id!==entry.record.id||!Number.isSafeInteger(data.revision)||Number(data.revision)<=entry.revision)throw Error('Sync response could not be verified.')
    entry={...entry,reviewBackup:undefined,revision:Number(data.revision),pending:entry.pending.slice(1),error:null}
    rows=rows.map(e=>e.record.id===entry!.record.id?entry!:e);await write(u,b,rows);synced++
   }catch(e){
    const error=e&&typeof e==='object'?e as {code?:unknown;message?:unknown}:null
    const message=error?.code==='40001'&&error.message==='Maintenance record changed on another device'
     ? 'Changed on another device. Your changes remain on this phone; retrying alone will not resolve this conflict. Open Review differences.'
     : typeof error?.message==='string'?error.message:'Connection unavailable. Retry later.'
    entry={...entry,error:message};rows=rows.map(v=>v.record.id===entry!.record.id?entry!:v)
    await write(u,b,rows);failed++;break
   }
  }
 }
 return {synced,failed,remaining:rows.reduce((n,e)=>n+e.pending.length,0)}
})}
type Remote=import('../supabase/database.types').Database['public']['Tables']['garage_maintenance_records']['Row']
function fromRemote(v:Remote):MaintenanceRecord{return {id:v.id,bikeId:v.bike_id,componentId:v.component_id,title:v.title,status:v.status as MaintenanceStatus,performedOn:v.performed_on??'',dueOn:v.due_on??'',reason:v.reason??'',workDone:v.work_done??'',findings:v.findings??'',parts:v.parts??'',cost:v.cost_kes===null?'':String(v.cost_kes),notes:v.notes??'',updatedAt:v.updated_at}}
/** A definite offline result avoids a long network wait; unknown connectivity still allows an attempt. */
async function confirmedOffline():Promise<boolean>{
 try{const Network=await import('expo-network');const state=await new NetworkDeadline(1500).run(()=>Network.getNetworkStateAsync());return state.isConnected===false||state.isInternetReachable===false}catch{return false}
}
export async function refreshMaintenance(u:string,b:string):Promise<MaintenanceEntry[]>{
 if(await confirmedOffline())throw Error('Device is offline.')
 const remote:Remote[]=[];const deadline=new NetworkDeadline(12000);let page=0
 while(true){const result=await deadline.run(signal=>supabase.from('garage_maintenance_records').select('*').eq('user_id',u).eq('bike_id',b).order('id').range(page*200,page*200+199).abortSignal(signal));if(result.error)throw result.error
  for(const row of result.data){if(row.user_id!==u||row.bike_id!==b)throw Error('Maintenance data could not be verified.');validateRecord(fromRemote(row),b);remote.push(row)}
  if(result.data.length<200)break;page++
 }
 return serial(async()=>{const local=await read(u,b);const byId=new Map(local.map(e=>[e.record.id,e]))
  for(const row of remote){const prior=byId.get(row.id);if(!prior||(prior.pending.length===0&&row.revision>=prior.revision))byId.set(row.id,{record:fromRemote(row),revision:row.revision,pending:[],error:null})}
  const merged=[...byId.values()];await write(u,b,merged);return merged
 })
}

async function latestOnline(u:string,b:string,id:string){
 const {data,error}=await new NetworkDeadline(12000).run(signal=>supabase.from('garage_maintenance_records').select('*').eq('id',id).eq('user_id',u).eq('bike_id',b).abortSignal(signal).single())
 if(error)throw error
 if(!data||data.id!==id||data.user_id!==u||data.bike_id!==b||!Number.isSafeInteger(data.revision)||data.revision<1)throw Error('Online record could not be verified.')
 const record=fromRemote(data);validateRecord(record,b);return {record,revision:data.revision}
}
export type MaintenanceReview={local:MaintenanceEntry;online:{record:MaintenanceRecord;revision:number}}
export async function reviewMaintenance(u:string,b:string,id:string):Promise<MaintenanceReview>{
 const local=(await listMaintenance(u,b)).find(e=>e.record.id===id)
 if(!local?.pending.length||!local.error?.startsWith('Changed on another device.'))throw Error('Refresh history before reviewing this record.')
 return {local,online:await latestOnline(u,b,id)}
}
export function resolveMaintenance(u:string,b:string,review:MaintenanceReview,choice:MaintenanceRecord|null){return serial(async()=>{
 const id=review.local.record.id,rows=await read(u,b),entry=rows.find(e=>e.record.id===id)
 if(!entry||JSON.stringify(entry)!==JSON.stringify(review.local))throw Error('Your phone record changed. Reopen Review differences.')
 const latest=await latestOnline(u,b,id)
 if(latest.revision!==review.online.revision)throw Error('The online record changed again. Reopen Review differences.')
 if(choice){validateRecord(choice,b);if(choice.id!==id)throw Error('Record identity changed.')}
 const next:MaintenanceEntry=choice?{record:choice,revision:latest.revision,pending:[{mutationId:createRideId(),record:choice}],error:null,reviewBackup:{local:entry.record,online:latest.record}}:{record:latest.record,revision:latest.revision,pending:[],error:null}
 await write(u,b,rows.map(e=>e===entry?next:e))
})}
