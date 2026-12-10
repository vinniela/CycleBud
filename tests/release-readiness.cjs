const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const {startupGate}=require('../src/services/auth/startupGate.ts'),{trackedComponentKm}=require('../src/domain/garage/componentUsage.ts')
const delay=ms=>new Promise(r=>setTimeout(r,ms)), hold=()=>new Promise(()=>{})
;(async()=>{
 let shown=[],stalls=0,resolveCache
 let gate=startupGate(hold,async()=>'saved-owner',v=>shown.push(v),()=>stalls++,()=>{},1)
 await delay(10);assert.deepEqual(shown,['saved-owner']);gate.event(null);assert.deepEqual(shown,['saved-owner',null]);gate.close()
 shown=[];gate=startupGate(hold,()=>new Promise(r=>resolveCache=r),v=>shown.push(v),()=>{},()=>{},1)
 await delay(10);gate.event(null);resolveCache('old-user');await delay(1);assert.deepEqual(shown,[null]);gate.close()
 shown=[];gate=startupGate(hold,async()=>null,v=>shown.push(v),()=>stalls++,()=>{},1);await delay(10);assert.deepEqual(shown,[]);assert.equal(stalls,2);gate.close()
 const start='2026-11-05T09:00:00Z',ride={id:'r',userId:'u',bikeId:'b',lifecycle:'saved',syncState:'synced',startedAt:'2026-11-05T10:00:00Z',endedAt:'2026-11-05T11:00:00Z',metrics:{distanceKm:5}}
 const mixed=[ride,ride,{...ride,id:'late-upload',startedAt:'2026-11-01T11:00:00Z'},{...ride,id:'otherbike',bikeId:'x'},{...ride,id:'pending',syncState:'pending'},{...ride,id:'other-owner',userId:'v'}]
 assert.equal(trackedComponentKm(mixed,'u','b',start),5);assert.equal(trackedComponentKm(mixed,'u','b',start,'2026-11-05T10:30:00Z'),0);assert.equal(trackedComponentKm(mixed,'u','b'),null);assert.equal(trackedComponentKm(null,'u','b',start),null)
 const Module=require('node:module'),load=Module._load,store=new Map()
 Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return {__esModule:true,default:{getItem:async k=>store.get(k)??null,setItem:async(k,v)=>store.set(k,v)}};return load.call(this,n,p,m)}
 const local=require('../src/services/rides/localRideStore.ts');Module._load=load
 const failed={...ride,syncState:'failed',createdAt:start,points:[{timestamp:111}],metrics:{distanceKm:5}}
 await local.saveLocalRide(failed);await assert.rejects(local.holdBulkRetry('other',ride.id,true))
 await local.holdBulkRetry('u',ride.id,true);assert.equal((await local.listSyncCandidates('u')).length,0)
 assert.equal((await local.listSyncCandidates('u',true))[0].points.length,1);await local.holdBulkRetry('u',ride.id,false);assert.equal((await local.listSyncCandidates('u')).length,1)
 console.log('PASS held failed ride remains in storage and can rejoin bulk sync; foreign owner rejected')
 console.log('PASS offline owner fallback, authoritative signout race and no cached account; component mileage counts eligible ride once within tracking period')
})().catch(e=>{console.error(e);process.exitCode=1})
