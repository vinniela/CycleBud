const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const mem=new Map(),index='@cyclebud/rides/index/v1',key=id=>`@cyclebud/rides/${id}/v1`;let failure=null,writes=[]
const storage={getItem:async k=>mem.has(k)?mem.get(k):null,setItem:async(k,v)=>{writes.push(k);if(failure?.key===k&&failure.when==='before'){failure=null;throw Error('simulated write failure')}mem.set(k,v);if(failure?.key===k&&failure.when==='after'){failure=null;throw Error('simulated lost acknowledgement')}},removeItem:async k=>mem.delete(k)}
const original=Module._load;Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return {__esModule:true,default:storage};return original.call(this,n,p,m)}
let store=require('../src/services/rides/localRideStore.ts')
const ride=id=>({id,userId:'rider',lifecycle:'saved',syncState:'synced',createdAt:new Date().toISOString(),points:[],metrics:{pausedTimeSec:0},updatedAt:new Date().toISOString()})
const restart=()=>{delete require.cache[require.resolve('../src/services/rides/localRideStore.ts')];store=require('../src/services/rides/localRideStore.ts')}
;(async()=>{
 await store.saveLocalRide(ride('original'));const before=mem.get(key('original'))
 failure={key:index,when:'before'};await assert.rejects(store.saveLocalRide(ride('index-fail')),/failure/);assert(!mem.has(key('index-fail')));assert.equal(mem.get(key('original')),before);assert.equal((await store.listLocalRides()).length,1)
 restart();await store.saveLocalRide(ride('index-fail'));assert((await store.listLocalRides()).some(r=>r.id==='index-fail'))
 failure={key:key('payload-fail'),when:'before'};await assert.rejects(store.saveLocalRide(ride('payload-fail')),/failure/);assert(JSON.parse(mem.get(index)).includes('payload-fail'));assert(!mem.has(key('payload-fail')));restart();assert(!(await store.listLocalRides()).some(r=>r.id==='payload-fail'));await store.saveLocalRide(ride('payload-fail'));assert((await store.listLocalRides()).some(r=>r.id==='payload-fail'))
 failure={key:key('lost-ack'),when:'after'};await assert.rejects(store.saveLocalRide(ride('lost-ack')),/acknowledgement/);restart();assert((await store.listLocalRides()).some(r=>r.id==='lost-ack'));await store.saveLocalRide(ride('lost-ack'));assert.equal((await store.listLocalRides()).filter(r=>r.id==='lost-ack').length,1)
 writes=[];failure={key:index,when:'before'};await store.saveLocalRide({...ride('original'),title:'new checkpoint'});assert(!writes.includes(index));assert.equal((await store.loadLocalRide('original')).title,'new checkpoint');failure=null
 failure={key:key('original'),when:'before'};const saved=mem.get(key('original'));await assert.rejects(store.saveLocalRide({...ride('original'),title:'unsaved'}),/failure/);assert.equal(mem.get(key('original')),saved)
 failure={key:index,when:'before'};await assert.rejects(store.restoreLocalRideIfAbsent(ride('cloud')),/failure/);assert(!mem.has(key('cloud')));restart();assert.equal(await store.restoreLocalRideIfAbsent(ride('cloud')),true)
 failure={key:key('cloud2'),when:'before'};await assert.rejects(store.restoreLocalRideIfAbsent(ride('cloud2')),/failure/);restart();assert.equal(await store.restoreLocalRideIfAbsent(ride('cloud2')),true);assert.equal((await store.listLocalRides()).filter(r=>r.id==='cloud2').length,1)
 await store.discardLocalRide('discarded');await assert.rejects(store.saveLocalRide(ride('discarded')),/discarded/);assert.equal(await store.restoreLocalRideIfAbsent(ride('discarded')),false)
 await Promise.all([store.saveLocalRide(ride('concurrent1')),store.saveLocalRide(ride('concurrent2'))]);const all=await store.listLocalRides();assert(all.some(r=>r.id==='concurrent1')&&all.some(r=>r.id==='concurrent2'))
 console.log('PASS simulated index/payload failures, acknowledgement loss, restart/retry, existing checkpoints, cloud restore, tombstones and concurrent saves')
})().catch(e=>{console.error(e);process.exitCode=1})
