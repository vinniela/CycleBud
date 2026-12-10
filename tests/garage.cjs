const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const memory=new Map(),remote=new Map()
const first='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',second='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
let account='owner',failCache=false,loseResponse=false,metricError=false,profileError=false,metricRows
let hangTable=null,hangSave=false,lateResolve=null,signals=[],checks=0
const storage={async getItem(k){return memory.get(k)??null},async setItem(k,v){if(failCache)throw Error('disk full');memory.set(k,v)}}
const client={rpc(name,args){assert.equal(name,'set_bike_retired');const q={abortSignal(){return q},then(resolve,reject){return Promise.resolve().then(()=>{
 const row=remote.get(args.p_bike_id)
 if(!row||row.user_id!==account)return {data:null,error:{message:'owner policy'}}
 const next={...row,retired_at:args.p_retired?(row.retired_at??new Date().toISOString()):null};remote.set(row.id,next)
 if(loseResponse)throw Error('response lost')
 return {data:next,error:null}
 }).then(resolve,reject)}};return q},from(table){let row,owner;const q={
 select(){return q},eq(k,v){if(k==='user_id')owner=v;return q},order(){return q},
 abortSignal(signal){signals.push(signal);return q},upsert(v){row=v;return q},single(){return q},
 then(resolve,reject){return Promise.resolve().then(()=>{
  if((row&&hangSave)||(!row&&table===hangTable))return new Promise(r=>{lateResolve=r})
  if(row){
   const existing=remote.get(row.id)
   if(row.user_id!==account||(existing&&existing.user_id!==account))return {data:null,error:{message:'owner policy'}}
   remote.set(row.id,{...existing,...row})
   if(loseResponse)throw Error('response lost')
   return {data:mismatch?{...remote.get(row.id),ownership_date:null}:remote.get(row.id),error:null}
  }
  if(table==='bike_activity_metrics')return {data:metricRows??[...remote.values()].filter(b=>b.user_id===owner&&owner===account).map(b=>({bike_id:b.id,user_id:owner,recorded_activity_km:5,completed_ride_count:2})),error:metricError?{message:'offline metrics'}:null}
  return {data:[...remote.values()].filter(b=>b.user_id===owner&&owner===account),error:profileError?{message:'offline profiles'}:null}
 }).then(resolve,reject)}
 };return q}}
let mismatch=false
const originalLoad=Module._load
Module._load=function(name,parent,main){
 if(name==='@react-native-async-storage/async-storage')return {__esModule:true,default:storage}
 if(name==='../supabase/client')return {supabase:client}
 return originalLoad.call(this,name,parent,main)
}
const g=require('../src/services/garage/garage.ts'),p=require('../src/domain/garage/garagePresentation.ts')
const {createLocalRide}=require('../src/domain/rides/factory.ts')
function pass(name){checks++;console.log('PASS '+name)}
async function main(){
 const draft={id:first,name:'  Commute  ',type:'commuter',brand:'',model:''}
 await assert.rejects(g.saveBike('owner',{...draft,name:' '}));assert.equal(remote.size,0)
 loseResponse=true;await assert.rejects(g.saveBike('owner',draft),/response lost/);assert.equal(remote.size,1)
 loseResponse=false;const bike=await g.saveBike('owner',draft);assert.equal(remote.size,1);assert.equal(bike.name,'Commute')
 pass('validation and stable-ID retry after an uncertain save')
 await g.cacheSavedBike('owner',bike);assert.equal((await g.loadCachedBikes('owner')).length,1)
 memory.set('@cyclebud/garage/v1/other',JSON.stringify([bike]));assert.deepEqual(await g.loadCachedBikes('other'),[])
 memory.set('@cyclebud/garage/v1/other','broken');assert.deepEqual(await g.loadCachedBikes('other'),[])
 await assert.rejects(g.cacheSavedBike('other',bike),/different account/)
 account='other';await assert.rejects(g.saveBike('other',draft));assert.equal(remote.get(first).user_id,'owner');account='owner'
 pass('cache and save account isolation, including corrupt cached profiles')
 const ride=createLocalRide({userId:'owner',bikeId:bike.id,bikeName:bike.name})
 await g.saveBike('owner',{...draft,name:'Renamed'})
 assert.equal(ride.bikeName,'Commute');assert.equal(ride.bikeId,first);assert.equal(createLocalRide({userId:'owner'}).bikeId,null)
 pass('rename preserves ride snapshot and rides without a bicycle stay unassigned')
 let data=await g.fetchGarage('owner')
 assert.equal(data.activity[0].distanceKm,5);assert.equal(data.activity[0].rideCount,2)
 assert.equal(data.activitySource,'live');assert(data.activityAsOf);assert.equal(data.profileError,null)
 const asOf=data.activityAsOf
 assert.equal((await g.loadCachedGarage('owner')).activity[0].rideCount,2)
 pass('server totals are cached with a confirmation time')
 metricError=true;remote.set(second,{...bike,id:second,name:'New online bike'})
 data=await g.fetchGarage('owner')
 assert.equal(data.bikes.length,2);assert.equal(data.activitySource,'cached');assert.equal(data.activityAsOf,asOf)
 assert.equal(data.activityError,'offline metrics');assert.equal(data.profileError,null)
 assert.equal((await g.loadCachedBikes('owner')).length,2)
 assert.equal(data.activity.find(a=>a.bikeId===second),undefined)
 assert.match(p.garageTotalsLabel(undefined),/No confirmed total/);assert.doesNotMatch(p.garageTotalsLabel(undefined),/0\.00/)
 pass('failed totals preserve new online bicycle profiles and never invent zero for a new bicycle')
 profileError=true
 data=await g.fetchGarage('owner')
 assert.equal(data.bikes.length,2);assert.equal(data.activitySource,'cached');assert.equal(data.activity[0].distanceKm,5)
 assert.match(p.garageStatus(data),/last confirmed/);assert.match(p.garageAsOfLabel(data.activitySource,data.activityAsOf),/Last confirmed/)
 pass('fully offline refresh retains dated totals and usable cached bicycles')
 metricError=false;data=await g.fetchGarage('owner')
 assert.equal(data.profileError,'offline profiles');assert.equal(data.activitySource,'live');assert.equal(data.activity.length,2)
 pass('profile failure does not discard a successful mileage response')
 profileError=false
 for(const rows of [
  [{bike_id:first,user_id:'other',recorded_activity_km:1000,completed_ride_count:5}],
  [{bike_id:first,user_id:'owner',recorded_activity_km:-1,completed_ride_count:2}],
  [{bike_id:first,user_id:'owner',recorded_activity_km:null,completed_ride_count:2}],
  [{bike_id:first,user_id:'owner',recorded_activity_km:5,completed_ride_count:0.5}],
  Array(2).fill({bike_id:first,user_id:'owner',recorded_activity_km:5,completed_ride_count:2})
 ]){
  metricRows=rows;data=await g.fetchGarage('owner')
  assert.equal(data.activitySource,'cached');assert(data.activityError);assert.equal(data.activity[0].distanceKm,5)
 }
 metricRows=undefined
 pass('foreign, negative, null, fractional-count and duplicate totals cannot replace confirmed evidence')
 const snapshotKey='@cyclebud/garage/activity/v1/owner',good=memory.get(snapshotKey)
 for(const raw of ['null','broken',JSON.stringify({version:1,userId:'other',confirmedAt:asOf,activity:[]})]){
  memory.set(snapshotKey,raw);const s=await g.loadCachedGarage('owner')
  assert.equal(s.activity,null);assert.equal(s.bikes.length,2)
 }
 memory.set(snapshotKey,good)
 await Promise.all([g.cacheSavedBike('owner',{...bike,name:'First'}),g.cacheSavedBike('owner',{...bike,id:second,name:'Second'})])
 assert.equal((await g.loadCachedBikes('owner')).length,2)
 pass('corrupt or foreign metric snapshots leave bicycles usable; concurrent bike cache writes preserve both entries')
 failCache=true;data=await g.fetchGarage('owner')
 assert.equal(data.cacheWarning,true);assert.equal(data.activitySource,'live');assert.equal(data.bikes.length,2)
 failCache=false;data=await g.fetchGarage('owner');assert.equal(data.cacheWarning,false)
 pass('cache write failure keeps confirmed online results and a later refresh recovers')
 hangTable='bike_activity_metrics'
 const oldRefresh=g.fetchGarage('owner')
 await new Promise(r=>setImmediate(r))
 const releaseOld=lateResolve
 const third={...bike,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',name:'Saved while an old screen refresh was pending'}
 await g.cacheSavedBike('owner',third)
 releaseOld({data:[{bike_id:first,user_id:'owner',recorded_activity_km:5,completed_ride_count:2}],error:null})
 await oldRefresh;hangTable=null
 assert.equal((await g.loadCachedBikes('owner')).length,3)
 pass('an older in-flight refresh cannot erase a newer saved bicycle from the offline cache')
 const realSetTimeout=global.setTimeout
 global.setTimeout=(fn,ms,...args)=>realSetTimeout(fn,ms>=11000&&ms<=12000?5:ms,...args)
 try{
  hangTable='bike_activity_metrics';signals=[]
  data=await g.fetchGarage('owner')
  assert.equal(data.bikes.length,2);assert.equal(data.activitySource,'cached');assert.match(data.activityError,/timed out/)
  assert(signals.some(s=>s.aborted))
  const preserved=memory.get(snapshotKey)
  lateResolve({data:[{bike_id:first,user_id:'owner',recorded_activity_km:999,completed_ride_count:999}],error:null})
  await new Promise(r=>setImmediate(r))
  assert.equal(memory.get(snapshotKey),preserved)
  hangTable=null;hangSave=true
  await assert.rejects(g.saveBike('owner',draft),/timed out/)
  lateResolve({data:{...bike,name:'Late'},error:null});await new Promise(r=>setImmediate(r))
  hangSave=false
  await g.saveBike('owner',draft);assert.equal(remote.size,2)
 }finally{global.setTimeout=realSetTimeout;hangTable=null;hangSave=false}
 pass('ignored aborts still release read/save operations at deadline; late response cannot overwrite confirmed cache')
 metricRows=[{bike_id:first,user_id:'owner',recorded_activity_km:'0.000',completed_ride_count:0}]
 data=await g.fetchGarage('owner')
 assert.equal(data.activity[0].distanceKm,0);assert.match(p.garageTotalsLabel(data.activity[0]),/0\.00 km/)
 assert.equal(data.activity.find(a=>a.bikeId===second),undefined)
 assert.equal((await g.loadCachedGarage('other')).activity,null)
 pass('confirmed zero is distinct from missing totals and snapshots are scoped to the account')
 const details={...draft,notes:'  Private note  ',frameIdentifier:'  FRAME-1 ',ownershipDate:'2020-02-29'}
 mismatch=true;await assert.rejects(g.saveBike('owner',details),/could not be verified/);mismatch=false
 const rich=await g.saveBike('owner',details);assert.equal(rich.notes,'Private note');assert.equal(rich.frame_identifier,'FRAME-1');assert.equal(rich.ownership_date,'2020-02-29')
 for(const ownershipDate of ['2023-02-29','2020-13-01','99-01-01','9999-01-01'])await assert.rejects(g.saveBike('owner',{...details,ownershipDate}))
 await assert.rejects(g.saveBike('owner',{...details,notes:'x'.repeat(2001)}))
 await assert.rejects(g.saveBike('owner',{...details,frameIdentifier:'x'.repeat(121)}))
 const cleared=await g.saveBike('owner',{...details,notes:'',frameIdentifier:'',ownershipDate:''});assert.equal(cleared.notes,null);assert.equal(cleared.ownership_date,null)
 pass('optional profile fields trim/clear correctly; invalid dates and oversized inputs fail before upload')
 loseResponse=true;await assert.rejects(g.setBikeRetired('owner',first,true),/response lost/);loseResponse=false
 const retired=await g.setBikeRetired('owner',first,true),stamp=retired.retired_at
 assert.equal((await g.setBikeRetired('owner',first,true)).retired_at,stamp)
 await g.cacheSavedBike('owner',retired)
 assert(!(await g.loadCachedBikes('owner')).some(b=>b.id===first));assert((await g.loadCachedGarage('owner')).bikes.some(b=>b.id===first&&b.retired_at))
 await g.saveBike('owner',{...details,name:'Edited retired bicycle'});assert.equal(remote.get(first).retired_at,stamp)
 account='other';await assert.rejects(g.setBikeRetired('other',first,true),e=>e.message==='owner policy');account='owner'
 pass('retirement retry is idempotent; active selection excludes archived bikes while history remains; profile editing cannot reactivate')
 const restored=await g.setBikeRetired('owner',first,false);await g.cacheSavedBike('owner',restored)
 assert((await g.loadCachedBikes('owner')).some(b=>b.id===first))
 const again=await g.setBikeRetired('owner',first,true);failCache=true;await assert.rejects(g.cacheSavedBike('owner',again),/disk full/)
 assert(!(await g.loadCachedBikes('owner')).some(b=>b.id===first));assert((await g.loadCachedGarage('owner')).bikes.find(b=>b.id===first).retired_at)
 failCache=false;await g.cacheSavedBike('owner',again)
 delete require.cache[require.resolve('../src/services/garage/garage.ts')]
 const restarted=require('../src/services/garage/garage.ts');assert(!(await restarted.loadCachedBikes('owner')).some(b=>b.id===first))
 assert((await restarted.loadCachedGarage('owner')).bikes.some(b=>b.id===first));assert.equal((await restarted.loadCachedGarage('owner')).activity[0].distanceKm,0)
 pass('restore works; known retirement survives failed cache in-process and persisted retirement survives module restart without changing mileage')
 console.log(checks+' Garage checks passed')
}
main().catch(e=>{console.error(e);process.exitCode=1})

