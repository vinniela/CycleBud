const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const data=new Map(), index='@cyclebud/rides/index/v1';let writes=[]
const storage={getItem:async k=>data.has(k)?data.get(k):null,setItem:async(k,v)=>{writes.push(k);data.set(k,v)},removeItem:async k=>data.delete(k)}
const original=Module._load;Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return {__esModule:true,default:storage};return original.call(this,n,p,m)}
const store=require('../src/services/rides/localRideStore.ts'),ride={id:'old',userId:'owner',lifecycle:'saved',syncState:'pending',metrics:{pausedTimeSec:0}}
;(async()=>{
 assert.deepEqual(await store.listLocalRides(),[]);await store.saveLocalRide(ride)
 const oldPayload=data.get('@cyclebud/rides/old/v1')
 for(const corrupt of ['{broken','null','{}','["old",23]','']){
  data.set(index,corrupt);writes=[]
  await assert.rejects(store.saveLocalRide({...ride,id:'new'}),/index could not be read/)
  assert.equal(data.get(index),corrupt);assert.equal(data.get('@cyclebud/rides/old/v1'),oldPayload)
  assert(!data.has('@cyclebud/rides/new/v1'));assert.equal(writes.length,0)
  await assert.rejects(store.listLocalRides(),/index could not be read/)
 }
 data.set(index,JSON.stringify(['old']));assert.equal((await store.listLocalRides()).length,1)
 await store.saveLocalRide({...ride,id:'new'});assert.equal((await store.listLocalRides()).length,2)
 console.log('PASS corrupt index fails closed without overwriting the index or ride payload; valid index can recover and later writes succeed')
})().catch(e=>{console.error(e);process.exitCode=1})
