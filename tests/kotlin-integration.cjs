const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const disk=new Map(),sessions=new Map(),outcomes=new Map();let failCleanup=false;let failWrite=false,expoRunning=false,failDispatch=false,failReply=false,clock=Date.now(),seq=0,dispatches=0
const storage={async getAllKeys(){return [...disk.keys()]},async getItem(k){return disk.get(k)??null},async setItem(k,v){if(failWrite&&k.startsWith('@cyclebud/rides/')&&!k.includes('index')){failWrite=false;throw Error('Disk full')}disk.set(k,v)},async removeItem(k){disk.delete(k)}}
const native={
 async command(id,rideId,action){
  dispatches++
  if(failDispatch){failDispatch=false;return 'REJECTED_BEFORE_DISPATCH: foreground unavailable'}
  if(!outcomes.has(id)){
   let s=sessions.get(rideId);const active=[...sessions.values()].find(x=>x.state!=='ENDED');assert(!active||active.id===rideId)
   if(action==='start'){assert(!s);s={id:rideId,state:'ACTIVE',startedAt:++clock,endedAt:null,interval:1,acceptAfter:clock,persistedPoints:0,lastFixAt:0,lastWriteAt:0,rows:[],controls:[]};sessions.set(rideId,s)}
   if(action==='pause'){assert(s);s.state='PAUSED'}
   if(action==='resume'){assert.equal(s.state,'PAUSED');s.state='ACTIVE';s.interval++;s.acceptAfter=++clock}
   if(action==='end'){assert(s);s.state='ENDED';s.endedAt=++clock}
   s.controls.push({id,action,at:++clock});outcomes.set(id,'APPLIED')
  }
  if(failReply){failReply=false;throw Error('Bridge reply interrupted')}
  return id
 },
 async snapshot(id){const s=[...sessions.values()].find(x=>x.state!=='ENDED')??[...sessions.values()].at(-1)??null;return JSON.stringify({session:s,health:s?.state==='ACTIVE'?'RECORDING_HEALTHY':'STOPPED',serviceRunning:s?.state!=='ENDED',requestRegistered:s?.state==='ACTIVE',commandCommitted:outcomes.has(id),commandOutcome:outcomes.get(id)??null,lastError:'',storageFailed:false})},
 async projection(id,cursor){const s=sessions.get(id);return JSON.stringify(s?{session:s,controls:s.controls,points:s.rows.filter(p=>p.seq>cursor).slice(0,200)}:{session:null})},
 async discard(id){if(failCleanup){failCleanup=false;throw Error('cleanup unavailable')}sessions.delete(id)},async mark(){},async evidence(){return '{}'},async events(){return '[]'}
}
const location={async hasStartedLocationUpdatesAsync(){return expoRunning},async hasServicesEnabledAsync(){return true},async getForegroundPermissionsAsync(){return {status:'granted',android:{accuracy:'fine'}}}}
const orig=Module._load
Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return storage;if(n==='react-native')return {AppState:{currentState:'active'}};if(n==='expo-location')return location;if(n==='expo-modules-core')return {requireOptionalNativeModule:()=>native};return orig.call(this,n,p,m)}
const store=require('../src/services/rides/localRideStore.ts'),{createLocalRide}=require('../src/domain/rides/factory.ts'),{projectPage}=require('../src/services/location/kotlin/projection.ts')
const adapterPath=require.resolve('../src/services/location/kotlin/adapter.ts');let adapter=require(adapterPath)
function fix(id){const s=sessions.get(id);assert.equal(s.state,'ACTIVE');const at=++clock;const row={seq:++s.persistedPoints,interval:s.interval,fixAt:at,receivedAt:at+1,writeAt:at+2,point:{latitude:-1.2,longitude:36.8+s.persistedPoints*.00001,accuracyM:5,altitudeM:1500,speedMps:4}};s.rows.push(row);s.lastFixAt=at;s.lastWriteAt=at+2}
let checks=0;async function check(name,fn){await fn();checks++;console.log('PASS',name)}
;(async()=>{
 const seed=createLocalRide({userId:'alice',bikeId:'bike-one'});let ride
 await check('new Kotlin ride preserves identity, owner and bicycle',async()=>{ride=await adapter.start(seed);assert.equal(ride.id,seed.id);assert.equal(ride.userId,'alice');assert.equal(ride.bikeId,'bike-one');assert.equal(ride.lifecycle,'active');assert.equal(ride.recordingEngine,'kotlin_v1')})
 await check('native points survive projection failure and import exactly once',async()=>{fix(seed.id);fix(seed.id);failWrite=true;await assert.rejects(adapter.read(seed),/Disk full/);assert.equal(sessions.get(seed.id).rows.length,2);ride=(await adapter.read(seed)).ride;assert.equal(ride.points.length,2);assert.equal(ride.kotlinCursor,2);assert.equal((await adapter.read(seed)).ride.points.length,2)})
 await check('foreign account cannot read or command another ride',async()=>{await assert.rejects(adapter.read({...seed,userId:'bob'}),/another account/);await assert.rejects(adapter.pause({...seed,userId:'bob'}),/another account/)})
 await check('one unfinished owner prevents another start',async()=>{await assert.rejects(adapter.start(createLocalRide({userId:'alice'})),/existing ride/)})
 await check('pause/resume boundaries preserve points and exclude pause span',async()=>{ride=await adapter.pause(seed);assert.equal(ride.lifecycle,'paused');const count=ride.points.length;clock+=30000;ride=await adapter.start(seed);fix(seed.id);ride=(await adapter.read(seed)).ride;assert.equal(ride.points.length,count+1);assert(ride.recordingBreaks.some(b=>b.pointIndex===count));assert(ride.accumulatedPausedSec>=30)})
 await check('interrupted acknowledgement retains command across JS recreation',async()=>{failReply=true;await assert.rejects(adapter.pause(seed),/interrupted/);assert(disk.has('@cyclebud/kotlin/pending/v1'));const n=sessions.get(seed.id).controls.length;delete require.cache[adapterPath];adapter=require(adapterPath);ride=await adapter.reconcile(seed);assert.equal(ride.lifecycle,'paused');assert.equal(sessions.get(seed.id).controls.length,n);assert(!disk.has('@cyclebud/kotlin/pending/v1'))})
 await check('end imports all points before review and existing save enables sync',async()=>{ride=await adapter.end(seed);assert.equal(ride.lifecycle,'review');assert.equal(ride.points.length,3);ride=await adapter.save(seed);assert.equal(ride.lifecycle,'saved');assert.equal(ride.syncState,'pending');assert.equal(ride.bikeId,'bike-one');assert(sessions.get(seed.id).rows.length===3)})
 await check('reading saved native rides never overwrites synced app state',async()=>{
   const saved=await store.loadLocalRide(seed.id);await store.saveLocalRide({...saved,syncState:'synced',syncedAt:new Date().toISOString()});
   assert.equal((await adapter.read(seed)).ride.syncState,'synced');assert.equal((await store.loadLocalRide(seed.id)).syncState,'synced')
 })
 await check('native controls distinguish deliberate pause from missing GPS coverage',async()=>{
   const {recordingCoverage}=require('../src/domain/rides/recordingDiagnostics.ts');const r=await store.loadLocalRide(seed.id)
   const coverage=recordingCoverage(r,null,clock,15000);assert.equal(coverage.classification,'timestamped_windows');assert.equal(coverage.missingIntervals.length,0);assert.equal(coverage.recordingIntervals.length,2)
 })
 const second=createLocalRide({userId:'alice'})
 await check('start another ride without process restart',async()=>{ride=await adapter.start(second);assert.equal(ride.lifecycle,'active');assert.equal(ride.points.length,0)})
 await check('discard tombstone prevents native projection resurrection',async()=>{fix(second.id);await adapter.discard(second);assert.equal(await store.loadLocalRide(second.id),null);await assert.rejects(adapter.read(second),/discarded/)})
 await check('discard cleanup retries after tombstone and module restart; foreign owner rejected',async()=>{
 const seed=createLocalRide({userId:'alice'});await adapter.start(seed);fix(seed.id);await adapter.pause(seed);
 failCleanup=true;await assert.rejects(adapter.discard(seed),/cleanup unavailable/);
 assert.equal(await store.loadLocalRide(seed.id),null);
 await assert.rejects(adapter.discard({...seed,userId:'bob'}));
 delete require.cache[adapterPath];adapter=require(adapterPath);
 await adapter.discard(seed);assert.equal(sessions.has(seed.id),false);
 const second=createLocalRide({userId:'alice'});await adapter.start(second);failCleanup=true;await assert.rejects(adapter.discard(second));
 const third=createLocalRide({userId:'alice'});await adapter.start(third);assert.equal(sessions.has(second.id),false);await adapter.discard(third);
 })
 await check('Expo registration blocks a second native request',async()=>{expoRunning=true;const before=dispatches;await assert.rejects(adapter.start(createLocalRide({userId:'alice'})),/Expo recorder/);assert.equal(before,dispatches);expoRunning=false})
 const rejected=createLocalRide({userId:'alice'})
 await check('known pre-dispatch rejection unlocks retry without losing metadata',async()=>{failDispatch=true;await assert.rejects(adapter.start(rejected),/REJECTED_BEFORE/);assert(!disk.has('@cyclebud/kotlin/pending/v1'));assert.equal((await store.findRecoverableRide('alice')).id,rejected.id);ride=await adapter.start(rejected);assert.equal(ride.lifecycle,'active')})
 await check('sign out pauses and projects native recording',async()=>{fix(rejected.id);await adapter.signOut();assert.equal((await store.loadLocalRide(rejected.id)).lifecycle,'paused');assert.equal(sessions.get(rejected.id).state,'PAUSED')})
 await check('missing native sequence is rejected without advancing projection',async()=>{ride=await store.loadLocalRide(rejected.id);const page=JSON.parse(await native.projection(rejected.id,ride.kotlinCursor));page.session.persistedPoints++;page.points=[{seq:ride.kotlinCursor+2,interval:1,fixAt:++clock,point:{latitude:0,longitude:0}}];assert.throws(()=>projectPage(ride,page),/sequence/);assert.equal((await store.loadLocalRide(rejected.id)).kotlinCursor,ride.kotlinCursor)})
 await check('large native backlog survives multiple pages and finalizes without duplicate points',async()=>{
   await adapter.end(rejected);await adapter.save(rejected)
   const large=createLocalRide({userId:'alice'});await adapter.start(large);for(let i=0;i<1001;i++)fix(large.id)
   const partial=(await adapter.read(large)).ride;assert.equal(partial.points.length,800)
   const done=await adapter.end(large);assert.equal(done.points.length,1001);assert.equal(done.lifecycle,'review')
   assert.equal((await adapter.save(large)).points.length,1001)
 })
 await check('empty cleanup checks native storage, ownership, terminal state and synced protection',async()=>{
   const empty=createLocalRide({userId:'alice'});await adapter.start(empty);await adapter.end(empty);let saved=await adapter.save(empty)
   await assert.rejects(adapter.removeEmptySaved({...saved,userId:'bob'}),/another account/)
   await store.saveLocalRide({...saved,syncState:'synced'});await assert.rejects(adapter.removeEmptySaved(saved),/unsynced/)
   await store.saveLocalRide(saved);sessions.get(saved.id).persistedPoints=1
   await assert.rejects(adapter.removeEmptySaved(saved),/not confirmed empty/)
   assert(await store.loadLocalRide(saved.id));sessions.get(saved.id).persistedPoints=0
   await adapter.removeEmptySaved(saved);assert.equal(await store.loadLocalRide(saved.id),null);assert(!sessions.has(saved.id));assert(await store.isRideDiscarded(saved.id))
 })
 console.log(checks+' Kotlin integration checks passed (mock bridge; not Android device verification).')
})().catch(e=>{console.error(e);process.exitCode=1})
