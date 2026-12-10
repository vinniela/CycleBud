const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const memory=new Map(),remote=new Map();let offline=true,diskFail=false,loseResponse=false,conflictId='',delayFetch=null,seq=0
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12)
const owner='owner',bike=id(9)
const storage={getItem:async k=>memory.get(k)??null,setItem:async(k,v)=>{if(diskFail)throw Error('disk full');memory.set(k,v)}}
const client={rpc(_,args){return {abortSignal(){return Promise.resolve().then(()=>{
 const payload=args.p_record,old=remote.get(payload.id)
 if(payload.id===conflictId)return {data:null,error:{code:'40001',message:'Maintenance record changed on another device'}}
 if(old&&old.mutation===args.p_mutation_id)return {data:{id:payload.id,revision:old.revision},error:null}
 if((old?.revision??0)!==args.p_expected_revision)return {data:null,error:{code:'40001',message:'Maintenance record changed on another device'}}
 const value={...payload,user_id:owner,revision:(old?.revision??0)+1,mutation:args.p_mutation_id,updated_at:new Date().toISOString()};remote.set(payload.id,value)
 if(loseResponse){loseResponse=false;throw Error('response lost')}
 return {data:{id:payload.id,revision:value.revision},error:null}
 })}}},from(){let u,b,key;const q={select(){return q},eq(k,v){if(k==='id')key=v;if(k==='user_id')u=v;if(k==='bike_id')b=v;return q},order(){return q},range(){return q},abortSignal(){if(key)return {single:async()=>({data:remote.get(key),error:null})};return delayFetch??Promise.resolve({error:null,data:[...remote.values()].filter(v=>v.user_id===u&&v.bike_id===b)})}};return q}}
const original=Module._load
Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return {__esModule:true,default:storage};if(n==='../supabase/client')return {supabase:client};if(n==='expo-network')return {getNetworkStateAsync:async()=>({isConnected:!offline,isInternetReachable:!offline})};if(n.endsWith('/rides/id'))return {createRideId:()=>id(++seq)};return original.call(this,n,p,m)}
let svc=require('../src/services/garage/maintenance.ts')
const blank=n=>({id:id(n),bikeId:bike,componentId:null,title:'Inspect chain',status:'planned',performedOn:'',dueOn:'',reason:'',workDone:'',findings:'',parts:'',cost:'',notes:'',updatedAt:new Date().toISOString()})
;(async()=>{
 await svc.saveMaintenance(owner,blank(1));let rows=await svc.listMaintenance(owner,bike);assert.equal(rows[0].pending.length,1);assert.equal(rows[0].record.status,'planned')
 delete require.cache[require.resolve('../src/services/garage/maintenance.ts')];svc=require('../src/services/garage/maintenance.ts');assert.equal((await svc.listMaintenance(owner,bike)).length,1)
 assert.deepEqual(await svc.syncMaintenance(owner,bike),{synced:0,failed:0,remaining:1});assert.equal(remote.size,0)
 assert.equal((await svc.listMaintenance('another',bike)).length,0)
 const edit={...blank(1),status:'completed',workDone:'changed chain'};await svc.saveMaintenance(owner,edit);assert.equal((await svc.listMaintenance(owner,bike))[0].pending.length,2)
 offline=false;loseResponse=true;let result=await svc.syncMaintenance(owner,bike);assert.equal(result.failed,1);assert.equal(remote.size,1);assert.equal((await svc.listMaintenance(owner,bike))[0].pending.length,2)
 result=await svc.syncMaintenance(owner,bike);assert.equal(result.synced,2);assert.equal(result.remaining,0);assert.equal(remote.get(id(1)).revision,2);assert.equal(remote.get(id(1)).status,'completed')
 console.log('PASS offline persistence, restart, ordered edits, uncertain response retry and account isolation')
 await svc.saveMaintenance(owner,blank(2));await svc.saveMaintenance(owner,blank(3));conflictId=id(2);result=await svc.syncMaintenance(owner,bike)
 assert.equal(result.failed,1);assert.equal(result.synced,1);assert.equal(result.remaining,1);assert(remote.has(id(3)));assert.match((await svc.listMaintenance(owner,bike)).find(x=>x.record.id===id(2)).error,/changed/i)
 console.log('PASS one conflict does not prevent another record syncing and pending data remains')
 const before=memory.get('@cyclebud/maintenance/v1/owner/'+bike);diskFail=true;await assert.rejects(svc.saveMaintenance(owner,blank(4)),/disk full/);diskFail=false;assert.equal(memory.get('@cyclebud/maintenance/v1/owner/'+bike),before)
 memory.set('@cyclebud/maintenance/v1/owner/'+bike,'{broken');await assert.rejects(svc.saveMaintenance(owner,blank(4)),/kept unchanged/);assert.equal(memory.get('@cyclebud/maintenance/v1/owner/'+bike),'{broken');memory.set('@cyclebud/maintenance/v1/owner/'+bike,before)
 console.log('PASS storage failures and corrupt data cannot silently overwrite existing records')
 let release;delayFetch=new Promise(r=>release=r);const fetching=svc.refreshMaintenance(owner,bike);await new Promise(r=>setImmediate(r));await svc.saveMaintenance(owner,blank(4));release({error:null,data:[]});await fetching;delayFetch=null;assert((await svc.listMaintenance(owner,bike)).some(x=>x.record.id===id(4)))
 console.log('PASS local saves remain available while refresh waits and are preserved by the merge')
 // Two independently edited versions: keep the queued local version and the
 // current server version across retries and refresh; never auto-resolve.
 conflictId='';await svc.saveMaintenance(owner,blank(5));await svc.syncMaintenance(owner,bike)
 await svc.saveMaintenance(owner,{...blank(5),title:'Phone edit'})
 const serverBefore={...remote.get(id(5)),title:'Other device edit',revision:2,mutation:'other-device-mutation'};remote.set(id(5),serverBefore)
 result=await svc.syncMaintenance(owner,bike);assert.equal(result.failed,1)
 let local=(await svc.listMaintenance(owner,bike)).find(x=>x.record.id===id(5));assert.equal(local.record.title,'Phone edit');assert.equal(local.pending.length,1);assert.match(local.error,/retrying alone will not resolve/)
 assert.deepEqual(remote.get(id(5)),serverBefore);await svc.refreshMaintenance(owner,bike)
 local=(await svc.listMaintenance(owner,bike)).find(x=>x.record.id===id(5));assert.equal(local.record.title,'Phone edit');assert.equal(local.pending.length,1);assert.deepEqual(remote.get(id(5)),serverBefore)
 result=await svc.syncMaintenance(owner,bike);assert.equal(result.failed,1);assert.deepEqual(remote.get(id(5)),serverBefore)
 console.log('PASS conflicting local and remote versions survive refresh and retry with clear guidance')
 let review=await svc.reviewMaintenance(owner,bike,id(5))
 remote.set(id(5),{...serverBefore,revision:3})
 await assert.rejects(svc.resolveMaintenance(owner,bike,review,null),/changed again/)
 review=await svc.reviewMaintenance(owner,bike,id(5))
 await svc.resolveMaintenance(owner,bike,review,{...review.local.record,notes:'Reviewed'})
 await assert.rejects(svc.resolveMaintenance(owner,bike,review,null),/phone record changed/)
 await svc.syncMaintenance(owner,bike)
 assert.equal(remote.get(id(5)).revision,4);assert.equal(remote.get(id(5)).notes,'Reviewed')
 console.log('PASS stale review cannot replace either version; reviewed edit syncs once')
})().catch(e=>{console.error(e);process.exitCode=1})
