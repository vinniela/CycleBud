const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
let saved=null,nativeActive=false,cleanup=false;const calls=[]
const legacy=new Proxy({RIDE_LOCATION_TASK:'legacy',subscribeToRideRecording:()=>()=>{}},{get:(o,k)=>o[k]??(async r=>{calls.push('legacy:'+k);return r})})
const native=new Proxy({hasPendingDiscard:async()=>cleanup,engine:()=>({async snapshot(){return JSON.stringify({session:nativeActive?{state:'ACTIVE'}:null})}}),subscribe:()=>()=>{}},{get:(o,k)=>o[k]??(async r=>{calls.push('native:'+k);return r})})
const orig=Module._load;Module._load=function(n,p,m){if(n==='./expoRideLocation')return legacy;if(n==='./kotlin/adapter')return native;if(n==='../rides/localRideStore')return {async loadLocalRide(){return saved}};return orig.call(this,n,p,m)}
const api=require('../src/services/location/backgroundRideLocation.android.ts'),seed={id:'ride',userId:'alice',lifecycle:'ready'}
;(async()=>{
 await api.startBackgroundRide(seed);assert.equal(calls.pop(),'native:start')
 saved={...seed,lifecycle:'paused'};await api.startBackgroundRide(seed);assert.equal(calls.pop(),'legacy:startBackgroundRide')
 nativeActive=true;await assert.rejects(api.startBackgroundRide(seed),/native ride/);nativeActive=false
 saved={...seed,lifecycle:'active',recordingEngine:'kotlin_v1'}
 for(const [action,target] of [['pauseBackgroundRide','pause'],['endBackgroundRide','end'],['saveBackgroundRide','save'],['readBackgroundRide','read'],['reconcileBackgroundRide','reconcile'],['discardBackgroundRide','discard']]){await api[action](seed);assert.equal(calls.pop(),'native:'+target)}
 await assert.rejects(api.readBackgroundRide({...seed,userId:'bob'}),/another account/)
 saved=null;cleanup=true;await api.discardBackgroundRide(seed);assert.equal(calls.pop(),'native:discard');cleanup=false;
 await api.stopRecordingForSignOut();assert.deepEqual(calls.slice(-2),['native:signOut','legacy:stopRecordingForSignOut'])
 console.log('PASS actual Android router: new/native/legacy ownership, stale screen seeds, overlap prevention, foreign owner and sign-out ordering')
})().catch(e=>{console.error(e);process.exitCode=1})
