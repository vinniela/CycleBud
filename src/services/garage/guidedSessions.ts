import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Procedure } from '../../domain/garage/procedures'
export type GuidedSession={id:string;bikeId:string;procedure:Procedure;checkedStepIds:string[];notes:string;status:'in_progress'|'paused'|'stopped';updatedAt:string}
const key=(u:string,b:string)=>`@cyclebud/guided-drafts/v1/${u}/${b}`
let writes:Promise<unknown>=Promise.resolve()
function serial<T>(f:()=>Promise<T>):Promise<T>{const r=writes.then(f);writes=r.catch(()=>undefined);return r}
function valid(s:GuidedSession,b:string):boolean{
 return !!s&&typeof s.id==='string'&&s.bikeId===b&&!!s.procedure&&typeof s.procedure.id==='string'&&Number.isSafeInteger(s.procedure.version)&&s.procedure.version>0&&
  typeof s.procedure.title==='string'&&typeof s.procedure.description==='string'&&typeof s.procedure.sourceUrl==='string'&&typeof s.procedure.warning==='string'&&Array.isArray(s.procedure.steps)&&
  s.procedure.steps.every(x=>x&&typeof x.id==='string'&&typeof x.title==='string'&&typeof x.detail==='string')&&
  new Set(s.procedure.steps.map(x=>x.id)).size===s.procedure.steps.length&&Array.isArray(s.checkedStepIds)&&
  s.checkedStepIds.every(id=>s.procedure.steps.some(step=>step.id===id))&&new Set(s.checkedStepIds).size===s.checkedStepIds.length&&
  typeof s.notes==='string'&&s.notes.length<=2000&&['in_progress','paused','stopped'].includes(s.status)&&Number.isFinite(Date.parse(s.updatedAt))
}
async function read(u:string,b:string):Promise<GuidedSession[]>{const raw=await AsyncStorage.getItem(key(u,b));if(!raw)return [];try{const rows:unknown=JSON.parse(raw);if(!Array.isArray(rows)||!rows.every(x=>valid(x,b)))throw Error();return rows}catch{throw Error('Saved guided progress could not be read. It was kept unchanged.')}}
export const listGuidedDrafts=(u:string,b:string)=>serial(()=>read(u,b))
/** Durable device-only groundwork. It never creates a completed maintenance record. */
export function saveGuidedDraft(u:string,b:string,s:GuidedSession):Promise<void>{return serial(async()=>{if(!valid(s,b))throw Error('Invalid guided draft.');const rows=await read(u,b);await AsyncStorage.setItem(key(u,b),JSON.stringify([s,...rows.filter(x=>x.id!==s.id)]))})}
