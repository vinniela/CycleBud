const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const {NetworkDeadline}=require('../src/services/network/networkDeadline.ts')
const local=new Map(),remote=new Map();let connected=true,failIds=new Set(),hangId=null,release=null,storageFailId=null,listFail=false,offlineOnFailure=false,owner='owner',events=[],authCalls=0
const original=Module._load
Module._load=function(n,p,m){
 if(n==='../network/networkDeadline')return {NetworkDeadline:class extends NetworkDeadline{constructor(){super(35)}}}
 if(n==='expo-network')return {async getNetworkStateAsync(){return {isConnected:connected,isInternetReachable:connected}}}
 if(n==='./localRideStore')return {
  async loadLocalRide(id){return local.get(id)??null},
  async saveLocalRide(r){if(r.id===storageFailId)throw Error('checkpoint write failed');const saved=structuredClone(r);local.set(r.id,saved);return saved},
  async listSyncCandidates(user){if(listFail)throw Error('local index unavailable');return [...local.values()].filter(r=>r.userId===user&&r.lifecycle==='saved'&&['pending','failed','syncing'].includes(r.syncState))}
 }
 if(n==='../supabase/client')return {supabase:{
  auth:{async getUser(){authCalls++;return {data:{user:{id:owner}},error:null}}},
  from(){return {select(){const filters={};return {eq(k,v){filters[k]=v;return this},abortSignal(){return this},async maybeSingle(){const row=remote.get(filters.id);return {data:row?.user_id===filters.user_id?{...row,bike_id:row.bike_id??null}:null,error:null}}}},insert(row){return {abortSignal(){const duplicate=remote.has(row.id);if(!duplicate)remote.set(row.id,row);return Promise.resolve({error:duplicate?{code:'23505'}:null})}}}}},
  rpc(_,args){return {abortSignal(){events.push(args.p_ride_id);if(args.p_ride_id===hangId)return new Promise(r=>release=r);if(failIds.has(args.p_ride_id)){if(offlineOnFailure)connected=false;return Promise.resolve({error:{message:'bad geometry for '+args.p_ride_id}})}return Promise.resolve({error:null})}}}
 }}
 if(n==='./recordingBackup')return {async uploadRecordingDetails(){return new Date().toISOString()}}
 if(n==='./rideVerification')return {}
 return original.call(this,n,p,m)
}
const q=require('../src/services/rides/rideSync.ts')
const seed=(id,userId='owner')=>{const ride={id,userId,title:id,lifecycle:'saved',syncState:'pending',createdAt:new Date(1000).toISOString(),startedAt:new Date(1000).toISOString(),endedAt:new Date(4000).toISOString(),points:[{latitude:0,longitude:0,timestamp:1000},{latitude:0,longitude:0.001,timestamp:4000}],metrics:{distanceKm:0.1,durationSec:3,movingTimeSec:3,pausedTimeSec:0},syncAttemptCount:0};local.set(id,ride);return ride}
const settle=()=>new Promise(r=>setImmediate(r))
function reset(){local.clear();remote.clear();connected=true;failIds=new Set();hangId=null;release=null;storageFailId=null;listFail=false;offlineOnFailure=false;events=[]}
;(async()=>{
 reset();for(const id of ['first','bad','last'])seed(id);failIds.add('bad')
 const before=structuredClone(local.get('bad').points),progress=[]
 const off=q.subscribeToSyncQueue(()=>progress.push(q.getSyncQueueSnapshot('owner')))
 let result=await q.syncPendingRides('owner')
 assert.deepEqual(events,['first','bad','last']);assert.deepEqual([result.attempted,result.synced,result.failed,result.remaining],[3,2,1,0])
 assert.equal(result.stoppedReason,'completed');assert.equal(local.get('last').syncState,'synced');assert.equal(local.get('bad').syncState,'failed')
 assert.deepEqual(local.get('bad').points,before);assert.match(result.items[1].error,/bad geometry/)
 assert(progress.some(s=>s.busy&&s.currentRideId==='last'));assert.equal(progress.at(-1).busy,false)
 failIds.clear();result=await q.syncPendingRides('owner');assert.equal(result.attempted,1);assert.equal(result.synced,1);assert.equal(remote.size,3)
 off();console.log('PASS one failed ride does not stop later rides; progress, retained points, per-ride reason and duplicate-safe failed-only retry')
 reset();seed('offline-1');seed('offline-2');connected=false;const calls=authCalls
 result=await q.syncPendingRides('owner');assert.equal(result.attempted,0);assert.equal(result.remaining,2);assert.equal(result.stoppedReason,'offline');assert.equal(authCalls,calls);assert.equal(local.get('offline-1').syncState,'pending')
 connected=true;result=await q.syncPendingRides('owner');assert.equal(result.synced,2)
 console.log('PASS confirmed offline skips uploads without marking untouched rides failed; reconnect retries')
 reset();for(const id of ['lost','waiting-1','waiting-2'])seed(id);failIds.add('lost');offlineOnFailure=true
 result=await q.syncPendingRides('owner');assert.equal(result.failed,1);assert.equal(result.remaining,2);assert.equal(result.stoppedReason,'offline');assert.equal(local.get('waiting-1').syncState,'pending')
 console.log('PASS observed connection loss during a failed attempt preserves the unattempted queue')
 reset();seed('slow');seed('after-slow');hangId='slow'
 result=await q.syncPendingRides('owner');assert.equal(result.attempted,2);assert.equal(result.failed,1);assert.equal(result.synced,1)
 const failed=structuredClone(local.get('slow'));release({error:null});await settle();assert.deepEqual(local.get('slow'),failed)
 console.log('PASS a timeout alone is not classified offline; next ride succeeds and late response stays fenced')
 reset();seed('disk-failure');seed('after-disk');storageFailId='disk-failure'
 result=await q.syncPendingRides('owner');assert.equal(result.failed,1);assert.equal(result.synced,1);assert.equal(local.get('after-disk').syncState,'synced')
 console.log('PASS one local checkpoint failure remains isolated from the next saved ride')
 reset();for(const id of ['running','unattempted'])seed(id);hangId='running'
 const one=q.syncPendingRides('owner'),two=q.syncPendingRides('owner');assert.equal(one,two)
 await settle();q.stopSyncQueue('owner');assert.equal(q.getSyncQueueSnapshot('owner').stopRequested,true)
 release({error:null});result=await one;assert.equal(result.stoppedReason,'cancelled');assert.equal(result.synced,1);assert.equal(result.remaining,1);assert.equal(local.get('unattempted').syncState,'pending')
 console.log('PASS duplicate bulk taps share one batch; cancellation completes the current ride and preserves the rest')
 reset();seed('owned');seed('foreign','other')
 const listener=q.subscribeToSyncQueue(()=>{throw Error('screen failure')})
 result=await q.syncPendingRides('owner');listener();assert.equal(result.total,1);assert.equal(local.get('foreign').syncState,'pending')
 const copy=q.getSyncQueueSnapshot('owner');copy.items[0].status='failed';assert.equal(q.getSyncQueueSnapshot('owner').items[0].status,'synced');assert.equal(q.getSyncQueueSnapshot('other').total,0)
 console.log('PASS account isolation, observer failure isolation and immutable snapshot copies')
 reset();seed('retry-index');listFail=true
 await assert.rejects(q.syncPendingRides('owner'),/index unavailable/);assert.equal(q.getSyncQueueSnapshot('owner').busy,false)
 listFail=false;result=await q.syncPendingRides('owner');assert.equal(result.synced,1)
 console.log('PASS candidate-load failure releases the batch lock for a later retry')
})().catch(e=>{console.error(e);process.exitCode=1})

