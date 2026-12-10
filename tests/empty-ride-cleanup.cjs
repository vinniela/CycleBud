const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
let ride={id:'r',userId:'a',lifecycle:'saved',syncState:'pending',points:[],syncAttemptCount:0},removed=false,nativeCalls=0,remote=null,offline=false,syncBusy=false
const client={auth:{async getUser(){return {data:{user:{id:'a'}},error:null}}},from(){const q={select(){return q},eq(){return q},abortSignal(){return q},async maybeSingle(){return {data:remote,error:offline?Error('offline'):null}}};return q}}
const load=Module._load;Module._load=function(n,p,m){if(n==='./localRideStore')return {loadLocalRide:async()=>ride,discardLocalRide:async()=>{removed=true}};if(n==='./rideSync')return {withSyncExcluded:async(u,id,fn)=>{if(syncBusy)throw Error('busy');return fn()}};if(n.endsWith('/backgroundRideLocation'))return {removeEmptyNativeRide:async()=>{nativeCalls++;removed=true}};if(n.endsWith('/supabase/client'))return {supabase:client};return load.call(this,n,p,m)}
const {removeEmptyRide}=require('../src/services/rides/removeEmptyRide.ts')
;(async()=>{
await assert.rejects(removeEmptyRide('b','r'),/account/);ride.points=[{}];await assert.rejects(removeEmptyRide('a','r'),/empty/);ride.points=[];ride.syncState='synced';await assert.rejects(removeEmptyRide('a','r'),/empty/);ride.syncState='pending'
syncBusy=true;await assert.rejects(removeEmptyRide('a','r'),/busy/);syncBusy=false;ride.syncAttemptCount=1;offline=true;await assert.rejects(removeEmptyRide('a','r'),/kept/);offline=false;remote={id:'r'};await assert.rejects(removeEmptyRide('a','r'),/cloud record/);assert(!removed)
remote=null;ride.recordingEngine='kotlin_v1';await removeEmptyRide('a','r');assert.equal(nativeCalls,1);assert(removed)
console.log('PASS empty cleanup blocks foreign, nonempty, synced, concurrent sync, offline cloud uncertainty and existing cloud records; delegates native verification')
})().catch(e=>{console.error(e);process.exitCode=1})
