const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
let saved, calls=[], rpcError=null, mismatch=false, countyMismatch=false, owner='owner', failVerify=false
const remote=new Map(), local=new Map()
const abortable = work => ({abortSignal(){return work()}})
const client={auth:{async getUser(){return {data:{user:{id:owner}},error:null}}},from(name){return {select(){const filters={};return {eq(k,v){filters[k]=v;return this},abortSignal(){return this},async maybeSingle(){const row=remote.get(filters.id);return {data:row?.user_id===filters.user_id?{...row,bike_id:row.bike_id??null}:null,error:null}}}},insert(row){return abortable(async()=>{const duplicate=remote.has(row.id);if(!duplicate)remote.set(row.id,row);return {error:duplicate?{code:'23505'}:null}})}}},rpc(name,args){return abortable(async()=>{calls.push({name,args});return {error:rpcError}})}}
const original=Module._load
Module._load=function(name,parent,main){
 if(name==='./recordingBackup')return {async uploadRecordingDetails(){return new Date().toISOString()}}
 if(name==='../supabase/client')return {supabase:client}
 if(name==='./localRideStore')return {async loadLocalRide(id){return local.get(id)??null},async saveLocalRide(r){saved=structuredClone(r);local.set(r.id,saved);return saved},async listSyncCandidates(){return []}}
 if(name==='./rideVerification')return {async verifySyncedRide(id){if(failVerify)throw {message:'Network unavailable during verification'};return {exists:true,belongsToCurrentUser:true,completed:true,geometryPresent:true,countyCoverage:[{ride_km_in_county:saved.metrics.distanceKm+(countyMismatch?1:0)}],geometryPointCount:saved.points.length,ride:{measurement_version:'segments_v2',unassigned_distance_km:0,distance_km:saved.metrics.distanceKm+(mismatch?1:0)}}}}
 return original.call(this,name,parent,main)
}
const {syncRide}=require('../src/services/rides/rideSync.ts')
const {calculateRideMetrics}=require('../src/domain/rides/metrics.ts')
const input={bikeId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id:'ride-one',userId:'owner',lifecycle:'saved',syncState:'pending',startedAt:new Date(1000).toISOString(),endedAt:new Date(10000).toISOString(),createdAt:new Date(1000).toISOString(),accumulatedPausedSec:0,pauseStartedAt:null,distanceMethod:'segments_v2',recordingBreaks:[{pointIndex:2,reason:'pause'}],points:[{latitude:-1.28,longitude:36.82,timestamp:1000},{latitude:-1.28,longitude:36.821,timestamp:4000},{latitude:-1.28,longitude:36.9,timestamp:7000}],metrics:{elevationGainM:0},syncAttemptCount:0}
input.metrics=calculateRideMetrics(input)
async function main(){
 local.set(input.id,input)
 rpcError={code:'PGRST202',message:'Backend function missing'}
 await assert.rejects(syncRide(input));assert.equal(saved.syncState,'failed');assert.equal(saved.syncError,'Backend function missing');assert.equal(calls[0].name,'set_ride_geometry_v2')
 assert.equal(calls.length,1) // never silently falls back to bridging geometry
 rpcError=null;failVerify=true;await assert.rejects(syncRide(saved));assert.equal(saved.syncState,'failed')
 failVerify=false;mismatch=true;await assert.rejects(syncRide(saved),/Distance verification/);assert.equal(saved.syncState,'failed')
 mismatch=false;countyMismatch=true;await assert.rejects(syncRide(saved),/Distance verification/);assert.equal(saved.syncState,'failed')
 countyMismatch=false;const result=await syncRide(saved);assert.equal(result.syncState,'synced');assert.equal(remote.size,1);assert.equal(remote.get('ride-one').bike_id,input.bikeId)
 assert.deepEqual(calls.at(-1).args.p_break_indices,[2]);assert.deepEqual(calls.at(-1).args.p_timestamps,[1000,4000,7000])
 for(const change of [{bike_id:null},{user_id:'other'},{started_at:null},{ended_at:new Date(30000).toISOString()},{status:'draft'}]){
   const copy={...input,id:'conflict'};local.set(copy.id,copy)
   remote.set(copy.id,{...remote.get(input.id),id:copy.id,...change})
   const writes=calls.length
   await assert.rejects(syncRide(copy),/online ride does not match/)
   assert.equal(calls.length,writes);assert.equal(local.get(copy.id).syncState,'failed')
   assert.deepEqual(local.get(copy.id).points,input.points)
  }
 const count=calls.length;await syncRide(result);assert.equal(calls.length,count)
 const legacy={...input,id:'old-ride',distanceMethod:undefined};local.set(legacy.id,legacy);await syncRide(legacy);assert.equal(calls.at(-1).name,'set_ride_geometry')
 owner='different';local.set('wrong-owner',{...input,id:'wrong-owner'});await assert.rejects(syncRide({...input,id:'wrong-owner'}),/different user/);assert.equal(remote.has('wrong-owner'),false)
 console.log('PASS RPC selection, missing backend/no fallback, verification failure/mismatch, duplicate-safe retry, payload, synced no-op and ownership')
}
main().catch(e=>{console.error(e);process.exitCode=1})
