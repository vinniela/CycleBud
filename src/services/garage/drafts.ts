import AsyncStorage from '@react-native-async-storage/async-storage'
export type GarageDraft = {id:string}
export type DraftEntry<T extends GarageDraft>={value:T;revision:string;updatedAt:string}
let queue:Promise<unknown>=Promise.resolve()
function serial<T>(work:()=>Promise<T>):Promise<T>{const next=queue.then(work);queue=next.catch(()=>undefined);return next}
const key=(owner:string,scope:string)=>'@cyclebud/garage/drafts/v1/'+encodeURIComponent(owner)+'/'+encodeURIComponent(scope)
function validValue(value:unknown,scope:string):value is GarageDraft {
 if(!value||typeof value!=='object')return false
 const v=value as Record<string,unknown>
 if(typeof v.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.id))return false
 const strings=(fields:string[])=>fields.every(k=>typeof v[k]==='string'&&(v[k] as string).length<=2000)
 if(scope==='bicycles')return strings(['name','type','brand','model'])&&['road','mountain','gravel','commuter','touring','hybrid','other'].includes(String(v.type))&&['notes','frameIdentifier','ownershipDate'].every(k=>v[k]===undefined||typeof v[k]==='string')
 return scope.startsWith('components/')&&v.bikeId===scope.slice(11)&&strings(['itemId','category','brand','model','cost','notes','observation','installedOn'])&&typeof v.active==='boolean'&&(v.removedAt===null||typeof v.removedAt==='string')
}
async function read<T extends GarageDraft>(owner:string,scope:string):Promise<DraftEntry<T>[]>{
 const raw=await AsyncStorage.getItem(key(owner,scope));if(!raw)return []
 try{const data=JSON.parse(raw);if(data.version!==1||data.owner!==owner||data.scope!==scope||!Array.isArray(data.entries))throw Error()
 const ids=new Set<string>();for(const e of data.entries){if(!validValue(e?.value,scope)||typeof e.revision!=='string'||typeof e.updatedAt!=='string'||ids.has(e.value.id))throw Error();ids.add(e.value.id)}
 return data.entries
 }catch{throw Error('Saved drafts could not be read. They were kept unchanged. Retry before editing.')}
}
export function listGarageDrafts<T extends GarageDraft>(owner:string,scope:string){return serial(()=>read<T>(owner,scope))}
export function persistGarageDraft<T extends GarageDraft>(owner:string,scope:string,value:T):Promise<DraftEntry<T>>{
 // Capture immutable data before joining the storage queue.
 if(!owner||!validValue(value,scope))return Promise.reject(Error('Draft does not match this bicycle or form.'))
 const copy=JSON.parse(JSON.stringify(value)) as T
 return serial(async()=>{const rows=await read<T>(owner,scope);const entry={value:copy,revision:JSON.stringify(copy),updatedAt:new Date().toISOString()};await AsyncStorage.setItem(key(owner,scope),JSON.stringify({version:1,owner,scope,entries:[entry,...rows.filter(e=>e.value.id!==copy.id)]}));return entry})
}
/** A delayed save response may clear only the exact submitted revision. */
export function clearGarageDraft(owner:string,scope:string,id:string,revision:string){return serial(async()=>{
 const rows=await read(owner,scope),found=rows.find(e=>e.value.id===id)
 if(!found)return true
 if(found.revision!==revision)return false
 await AsyncStorage.setItem(key(owner,scope),JSON.stringify({version:1,owner,scope,entries:rows.filter(e=>e.value.id!==id)}));return true
})}
