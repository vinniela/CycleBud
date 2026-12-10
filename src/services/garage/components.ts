import { ends, sides, type Side, type End } from '../../domain/garage/position'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
import { validOwnershipDate } from '../../domain/garage/bikeProfile'

export const CATEGORIES = ['frame_fork','drivetrain','chain','cassette','brakes','wheels','tyres','pedals','controls','other'] as const
export type Category = typeof CATEGORIES[number]
export type ComponentRecord = { id:string; mountEnd?:End|null; mountSide?:Side|null; itemId:string; bikeId:string; category:Category; brand:string; model:string; cost:string; notes:string; observation:string; installedOn:string; trackedAt?:string; active:boolean; removedAt:string|null }
export type ComponentDraft = ComponentRecord
const key=(userId:string,bikeId:string)=>`@cyclebud/components/v1/${userId}/${bikeId}`
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
let writes:Promise<unknown>=Promise.resolve()
function serialized<T>(fn:()=>Promise<T>):Promise<T>{const result=writes.then(fn);writes=result.catch(()=>undefined);return result}
function valid(row:unknown,bikeId:string):row is ComponentRecord {
 if(!row||typeof row!=='object')return false
 const v=row as ComponentRecord
 return (v.mountEnd==null||ends.includes(v.mountEnd))&&(v.mountSide==null||sides.includes(v.mountSide))&&uuid.test(v.id)&&uuid.test(v.itemId)&&v.bikeId===bikeId&&CATEGORIES.includes(v.category)&&
  [v.brand,v.model,v.cost,v.notes,v.observation,v.installedOn].every(x=>typeof x==='string')&&typeof v.active==='boolean'&&(v.removedAt===null||typeof v.removedAt==='string')
}
export async function cachedComponents(userId:string,bikeId:string):Promise<ComponentRecord[]>{
 const raw=await AsyncStorage.getItem(key(userId,bikeId));if(!raw)return []
 try {const value:unknown=JSON.parse(raw);return Array.isArray(value)?value.filter(x=>valid(x,bikeId)):[]}catch{return []}
}
async function putCache(userId:string,bikeId:string,rows:ComponentRecord[]):Promise<void>{await serialized(()=>AsyncStorage.setItem(key(userId,bikeId),JSON.stringify(rows)))}
export async function fetchComponents(userId:string,bikeId:string):Promise<ComponentRecord[]>{
 const [installations,items]=await Promise.all([
  new NetworkDeadline(12000).run(signal=>supabase.from('bike_components').select('id,bike_id,component_item_id,mount_end,mount_side,reported_installed_on,created_at,is_active,removed_at').eq('bike_id',bikeId).not('component_item_id','is',null).order('created_at',{ascending:false}).abortSignal(signal)),
  new NetworkDeadline(12000).run(signal=>supabase.from('garage_component_items').select('id,user_id,category,brand,model,cost_kes,notes,condition_observation').eq('user_id',userId).abortSignal(signal))
 ])
 if(installations.error)throw installations.error;if(items.error)throw items.error
 const rows:ComponentRecord[]=installations.data.map(installation=>{
  const item=items.data.find(v=>v.id===installation.component_item_id)
  if(!item||item.user_id!==userId)throw Error('Component data could not be verified.')
  return {mountEnd:installation.mount_end as End|null,mountSide:installation.mount_side as Side|null,id:installation.id,itemId:item.id,bikeId:installation.bike_id,category:item.category as Category,brand:item.brand??'',model:item.model??'',cost:item.cost_kes===null?'':String(item.cost_kes),notes:item.notes??'',observation:item.condition_observation??'',trackedAt:installation.created_at,installedOn:installation.reported_installed_on??'',active:installation.is_active,removedAt:installation.removed_at}
 })
 if(!rows.every(row=>valid(row,bikeId)))throw Error('Component data could not be verified.')
 await putCache(userId,bikeId,rows)
 return rows
}
export async function saveComponent(userId:string,draft:ComponentDraft):Promise<void>{
 const cost=draft.cost.trim()===''?null:Number(draft.cost)
 if(!valid(draft,draft.bikeId)||!validOwnershipDate(draft.installedOn)||
  draft.brand.length>80||draft.model.length>80||draft.notes.length>2000||draft.observation.length>2000||
  (cost!==null&&(!Number.isFinite(cost)||cost<0)))throw Error('Check the date, cost and field lengths before saving.')
 const result=await new NetworkDeadline(12000).run(signal=>supabase.rpc('save_positioned_component',{
  p_end:draft.mountEnd??undefined,p_side:draft.mountSide??undefined,
  p_item_id:draft.itemId,p_install_id:draft.id,p_bike_id:draft.bikeId,p_category:draft.category,
  p_brand:draft.brand,p_model:draft.model,p_cost:cost as number,p_notes:draft.notes,p_condition:draft.observation,p_installed_on:(draft.installedOn||null) as string
 }).abortSignal(signal))
 if(result.error)throw result.error
 if(result.data!==draft.id)throw Error('Component save could not be verified. Retry this form.')
 await serialized(async()=>{const rows=await cachedComponents(userId,draft.bikeId);await AsyncStorage.setItem(key(userId,draft.bikeId),JSON.stringify([draft,...rows.filter(row=>row.id!==draft.id)]))})
}
export async function removeComponent(userId:string,bikeId:string,id:string):Promise<void>{
 if(!uuid.test(id))throw Error('Invalid component ID.')
 const result=await new NetworkDeadline(12000).run(signal=>supabase.rpc('remove_garage_component',{p_install_id:id}).abortSignal(signal))
 if(result.error)throw result.error
 if(result.data!==id)throw Error('Removal could not be confirmed. Retry.')
 await serialized(async()=>{const rows=await cachedComponents(userId,bikeId);await AsyncStorage.setItem(key(userId,bikeId),JSON.stringify(rows.map(row=>row.id===id?{...row,active:false,removedAt:null}:row)))})
}
