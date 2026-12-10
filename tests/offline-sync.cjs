const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const {NetworkDeadline}=require('../src/services/network/networkDeadline.ts')
const local=new Map(), remote=new Set();let hang='',release,signal,verifyCalls=0,insertCalls=0,authCalls=0
const pending=()=>new Promise(r=>{release=r})
const client={auth:{async getUser(){authCalls++;if(hang==='auth')return pending();return {data:{user:{id:'owner'}},error:null}}},from(){return {insert(row){return {abortSignal(s){signal=s;insertCalls++;remote.add(row.id);return hang==='insert'?pending():Promise.resolve({error:null})}}}}},rpc(){return {abortSignal(s){signal=s;return hang==='rpc'?pending():Promise.resolve({error:null})}}}}
const original=Module._load
Module._load=function(name,parent,main){
 if(name==='expo-network')return {async getNetworkStateAsync(){return {isConnected:hang!=='auth',isInternetReachable:hang!=='auth'}}}
 if(name==='../network/networkDeadline')return {NetworkDeadline:class extends NetworkDeadline{constructor(){super(35)}}}
 if(name==='./recordingBackup')return {async uploadRecordingDetails(ride,deadline){if(hang==='backup')await deadline.run(()=>pending());return new Date().toISOString()}}
 if(name==='../supabase/client')return {supabase:client}
 if(name==='./localRideStore')return {async loadLocalRide(id){return local.get(id)??null},async saveLocalRide(r){const c=structuredClone(r);local.set(r.id,c);return c},async listSyncCandidates(){return [...local.values()].filter(r=>['pending','failed','syncing'].includes(r.syncState))}}
 if(name==='./rideVerification')return {async verifySyncedRide(id,deadline){verifyCalls++;if(hang==='verify')await deadline.run(()=>pending());const r=local.get(id);return {exists:true,belongsToCurrentUser:true,completed:true,geometryPresent:true,geometryPointCount:r.points.length,countyCoverage:[],ride:{measurement_version:'segments_v2',unassigned_distance_km:r.metrics.distanceKm,distance_km:r.metrics.distanceKm}}}}
 return original.call(this,name,parent,main)
}
const {syncRide,syncPendingRides}=require('../src/services/rides/rideSync.ts')
const {calculateRideMetrics}=require('../src/domain/rides/metrics.ts')
const seed=id=>{const r={id,userId:'owner',lifecycle:'saved',syncState:'pending',startedAt:new Date(1000).toISOString(),endedAt:new Date(4000).toISOString(),createdAt:new Date(1000).toISOString(),accumulatedPausedSec:0,pauseStartedAt:null,distanceMethod:'segments_v2',recordingBreaks:[],points:[{latitude:0,longitude:0,timestamp:1000},{latitude:0,longitude:0.001,timestamp:4000}],metrics:{elevationGainM:0},syncAttemptCount:0};r.metrics=calculateRideMetrics(r);local.set(id,r);return r}
const settle=()=>new Promise(r=>setImmediate(r))
;(async()=>{
 for(const stage of ['auth','insert','rpc','verify','backup']){
  local.clear();hang=stage;const r=seed(stage);const beforeVerify=verifyCalls
  const p=syncRide(r);assert.equal(syncRide(r),p,'simultaneous calls reuse the same attempt')
  await assert.rejects(p,/Connection timed out/)
  const after=structuredClone(local.get(r.id));assert.notEqual(after.syncState,'syncing');assert.deepEqual(after.points,r.points)
  if(stage==='insert'||stage==='rpc')assert.equal(signal.aborted,true)
  release(stage==='auth'?{data:{user:{id:'owner'}},error:null}:{error:null});await settle()
  assert.deepEqual(local.get(r.id),after,'late result cannot overwrite local failure or continue upload')
  if(stage==='rpc')assert.equal(verifyCalls,beforeVerify)
  hang='';await syncRide(local.get(r.id));assert.equal(local.get(r.id).syncState,'synced')
 }
 local.clear();hang='auth';seed('queue-one');seed('queue-two');seed('queue-three');const before=authCalls
 const result=await syncPendingRides('owner');assert.equal(result.attempted,0);assert.equal(result.failed,0);assert.equal(result.remaining,3);assert.equal(result.stoppedReason,'offline');assert.equal(authCalls-before,0);assert.equal(local.get('queue-two').syncState,'pending');await settle()
 local.clear();hang='';const interrupted=seed('interrupted');interrupted.syncState='syncing';await syncRide(interrupted);assert.equal(local.get(interrupted.id).syncState,'synced')
 await assert.rejects(syncRide({...interrupted,id:'missing'}),/could not be loaded/)
 assert.equal(remote.size,6,'retries keep the same remote IDs')
 console.log('PASS offline auth/upload/RPC/verification deadlines, abort signals, preserved points, late-response fencing, duplicate tap lock, reconnect retry, confirmed-offline queue pause, interrupted-sync recovery and missing-local protection')
})().catch(e=>{console.error(e);process.exitCode=1})
