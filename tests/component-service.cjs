const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const values=new Map(),rows=new Map(),items=new Map();let failNetwork=false,failStorage=false,loseResponse=false,owner='owner'
const storage={getItem:async k=>values.get(k)??null,setItem:async(k,v)=>{if(failStorage)throw Error('disk full');values.set(k,v)}}
const client={
 from(table){let bike;const q={select(){return q},eq(k,v){if(k==='bike_id')bike=v;return q},not(){return q},order(){return q},abortSignal(){return q},then(ok,bad){return Promise.resolve().then(()=>{if(failNetwork)throw Error('offline');return {data:table==='bike_components'?[...rows.values()].filter(r=>r.bike_id===bike):[...items.values()].filter(i=>i.user_id===owner),error:null}}).then(ok,bad)}};return q},
 rpc(name,args){const q={abortSignal(){return q},then(ok,bad){return Promise.resolve().then(()=>{
 if(failNetwork)throw Error('offline')
 if(name==='save_positioned_component'){
 const previous=rows.get(args.p_install_id);if(previous&&previous.owner!==owner)return {error:{message:'denied'},data:null}
 items.set(args.p_item_id,{id:args.p_item_id,user_id:owner,category:args.p_category,brand:args.p_brand||null,model:args.p_model||null,cost_kes:args.p_cost,notes:args.p_notes||null,condition_observation:args.p_condition||null})
 if(!previous)rows.set(args.p_install_id,{id:args.p_install_id,bike_id:args.p_bike_id,component_item_id:args.p_item_id,reported_installed_on:args.p_installed_on,is_active:true,removed_at:null,owner})
 Object.assign(rows.get(args.p_install_id),{mount_end:args.p_end??null,mount_side:args.p_side??null});
 if(loseResponse)throw Error('response lost');return {data:args.p_install_id,error:null}
 }
 const row=rows.get(args.p_install_id);if(!row||row.owner!==owner)return {data:null,error:{message:'denied'}}
 row.is_active=false;row.removed_at=row.removed_at??'2026-10-27T00:00:00Z';return {data:row.id,error:null}
 }).then(ok,bad)}};return q}
}
const original=Module._load
Module._load=function(name,parent,main){if(name==='@react-native-async-storage/async-storage')return {__esModule:true,default:storage};if(name==='../supabase/client')return {supabase:client};return original.call(this,name,parent,main)}
const svc=require('../src/services/garage/components.ts')
const d={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',itemId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',bikeId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',category:'brakes',mountEnd:'rear',mountSide:'right',brand:'',model:'',cost:'',notes:'',observation:'',installedOn:'',active:true,removedAt:null}
;(async()=>{
 await assert.rejects(svc.saveComponent('owner',{...d,cost:'-1'}));await assert.rejects(svc.saveComponent('owner',{...d,installedOn:'2023-02-29'}));assert.equal(items.size,0)
 loseResponse=true;await assert.rejects(svc.saveComponent('owner',d));loseResponse=false;await svc.saveComponent('owner',d);assert.equal(items.size,1);assert.equal(rows.size,1)
 assert.equal((await svc.fetchComponents('owner',d.bikeId))[0].mountSide,'right');assert.equal((await svc.cachedComponents('owner',d.bikeId))[0].mountEnd,'rear');assert.equal((await svc.fetchComponents('owner',d.bikeId))[0].installedOn,'');assert.equal((await svc.cachedComponents('other',d.bikeId)).length,0)
 failNetwork=true;await assert.rejects(svc.fetchComponents('owner',d.bikeId));assert.equal((await svc.cachedComponents('owner',d.bikeId)).length,1);failNetwork=false
 failStorage=true;await assert.rejects(svc.removeComponent('owner',d.bikeId,d.id));failStorage=false;await svc.removeComponent('owner',d.bikeId,d.id)
 assert.equal((await svc.cachedComponents('owner',d.bikeId))[0].active,false)
 const n={...d,id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',itemId:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'};await svc.saveComponent('owner',n)
 const all=await svc.fetchComponents('owner',d.bikeId);assert.equal(all.length,2);assert.equal(all.find(r=>r.id===d.id).active,false);assert.equal(all.find(r=>r.id===n.id).active,true)
 owner='other';await assert.rejects(svc.removeComponent('other',d.bikeId,d.id));assert.equal((await svc.cachedComponents('other',d.bikeId)).length,0)
 console.log('PASS component validation, stable-ID retry, offline cache isolation, removal retry and replacement history')
})().catch(e=>{console.error(e);process.exitCode=1})
