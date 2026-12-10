const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const disk=new Map(),cloud=new Map(),details=new Map();let signedIn='owner',failIndex=false,failNetwork=false,cancel=false,delayDetails=null
const original=Module._load
const client={auth:{async getUser(){return {data:{user:{id:signedIn}},error:null}}},from(table){let fields,filters=[],limit=Infinity,single=false,mode='read',values
 const q={select(v){fields=v;return q},eq(k,v){filters.push(r=>r[k]===v);return q},gt(k,v){filters.push(r=>r[k]>v);return q},gte(k,v){filters.push(r=>r[k]>=v);return q},order(){return q},limit(n){limit=n;return q},abortSignal(){return q},single(){single=true;return q},maybeSingle(){single=true;return q},upsert(v){values=v;mode='upsert';return q},then(resolve,reject){return (async()=>{
 if(failNetwork)throw Error('Offline')
 if(mode==='upsert'){details.set(values.ride_id,values);return {error:null}}
 let rows=[...(table==='rides_api'?cloud:details).values()].filter(r=>filters.every(f=>f(r))).sort((a,b)=>(a.id??a.ride_id).localeCompare(b.id??b.ride_id)).slice(0,Math.min(limit,2))
 if(table==='ride_recording_details'&&delayDetails)await delayDetails
 return {data:single?rows[0]??null:rows,error:null}
 })().then(resolve,reject)}};return q}}
Module._load=function(name,parent,main){
 if(name==='@react-native-async-storage/async-storage')return {async getItem(k){return disk.get(k)??null},async setItem(k,v){if(failIndex&&k==='@cyclebud/rides/index/v1'){failIndex=false;throw Error('Index full')}disk.set(k,v)},async removeItem(k){disk.delete(k)}}
 if(name==='../supabase/client')return {supabase:client}
 return original.call(this,name,parent,main)
}
const {recordingDetails,restoreCloudRide}=require('../src/domain/rides/cloudRide.ts')
const store=require('../src/services/rides/localRideStore.ts'),{restoreMyRides,backupMyRecordingDetails}=require('../src/services/rides/rideRestore.ts')
const points=Array.from({length:8},(_,i)=>({latitude:-1,longitude:36+i*.001,timestamp:100000+i*3000,accuracyM:5,speedMps:3,altitudeM:1500+i,altitudeAccuracyM:3}))
const row=id=>({id,user_id:'owner',status:'completed',geometry_point_count:8,bike_id:'bike',title:'A ride',visibility:'private',created_at:new Date(100000).toISOString(),started_at:new Date(100000).toISOString(),ended_at:new Date(121000).toISOString(),distance_km:1,duration_sec:21,paused_time_sec:0,max_speed_kmh:10.8,measurement_version:'segments_v2',geometry_geojson:{type:'LineString',coordinates:points.map(p=>[p.longitude,p.latitude])},recorded_geometry_geojson:{type:'MultiLineString',coordinates:[points.slice(0,4).map(p=>[p.longitude,p.latitude]),points.slice(4).map(p=>[p.longitude,p.latitude])]}})
const full=id=>({schema:1,rideId:id,userId:'owner',points,breaks:[{pointIndex:4,reason:'pause'}],breaksComplete:true,bikeName:'Original bicycle'})
const job={cancelled:()=>cancel,progress(){}}
;(async()=>{
 const complete=restoreCloudRide(row('a'),full('a'),'owner');assert.equal(complete.restoration.kind,'complete');assert.deepEqual(complete.points,points);assert.equal(complete.bikeName,'Original bicycle');assert.equal(complete.lifecycle,'saved')
 const summary=restoreCloudRide(row('b'),null,'owner');assert.equal(summary.points.length,0);assert.equal(summary.restoredRoute.segments.length,2);assert.equal(summary.restoration.kind,'summary');assert.equal(summary.metrics.distanceKm,1)
 assert.throws(()=>restoreCloudRide(row('a'),full('a'),'other'),/another account/)
 assert.equal(restoreCloudRide(row('a'),{...full('a'),userId:'other'},'owner').restoration.kind,'summary')
 assert.equal(restoreCloudRide(row('a'),{...full('a'),points:[...points].reverse()},'owner').restoration.kind,'summary')
 assert.equal(restoreCloudRide({...row('a'),geometry_geojson:{type:'LineString',coordinates:points.map(p=>[p.longitude+1,p.latitude])}},full('a'),'owner').restoration.kind,'summary')
 assert.throws(()=>restoreCloudRide({...row('a'),duration_sec:null},null,'owner'),/incomplete/)
 await store.saveLocalRide({...complete,lifecycle:'active',syncState:'local'});assert.equal(await store.restoreLocalRideIfAbsent(complete),false);assert.equal((await store.loadLocalRide('a')).lifecycle,'active')
 await store.discardLocalRide('b');assert.equal(await store.restoreLocalRideIfAbsent(summary),false)
 failIndex=true;await assert.rejects(store.restoreLocalRideIfAbsent({...summary,id:'index-failure'}),/Index full/);assert.equal(await store.loadLocalRide('index-failure'),null);assert.equal(await store.restoreLocalRideIfAbsent({...summary,id:'index-failure'}),true);assert((await store.listLocalRides()).some(r=>r.id==='index-failure'))
 disk.clear();for(const id of ['a','b','c','d','e'])cloud.set(id,row(id));details.set('a',{ride_id:'a',user_id:'owner',payload:full('a')})
 const result=await restoreMyRides('owner',job);assert.deepEqual(result,{done:5,skipped:0,summary:4});assert.equal((await store.listLocalRides()).length,5)
 assert.deepEqual(await restoreMyRides('owner',job),{done:0,skipped:5,summary:0})
 // Alpha.9 could leave an existing payload absent from the index. A cloud row
 // supplies the known UUID: repair its index entry without replacing the payload.
 const indexKey='@cyclebud/rides/index/v1',localKey='@cyclebud/rides/a/v1',beforeRepair=disk.get(localKey)
 disk.set(indexKey,JSON.stringify(JSON.parse(disk.get(indexKey)).filter(id=>id!=='a')))
 await restoreMyRides('owner',job)
 assert.equal(disk.get(localKey),beforeRepair);assert((await store.listLocalRides()).some(r=>r.id==='a'))
 // Never reindex a different account's payload or a discarded ride.
 disk.set('@cyclebud/rides/foreign/v1',JSON.stringify({...complete,id:'foreign',userId:'other'}))
 assert.equal(await store.indexKnownLocalRide('foreign','owner'),false)
 assert(!JSON.parse(disk.get(indexKey)).includes('foreign'))
 disk.set('@cyclebud/rides/discarded/deleted/v1','true')
 disk.set('@cyclebud/rides/deleted/v1',JSON.stringify({...complete,id:'deleted'}))
 assert.equal(await store.indexKnownLocalRide('deleted','owner'),false)
 assert(!JSON.parse(disk.get(indexKey)).includes('deleted'))

 await store.saveLocalRide({...complete,id:'original',detailsBackupAt:null});cloud.set('original',row('original'))
 const backed=await backupMyRecordingDetails('owner',job);assert.equal(backed.done,1);assert(details.has('original'));assert((await store.loadLocalRide('original')).detailsBackupAt)
 signedIn='other';await assert.rejects(restoreMyRides('owner',job),/Sign in/);signedIn='owner'
 cloud.set('f',row('f'));let release;delayDetails=new Promise(r=>release=r);const pending=restoreMyRides('owner',job);await new Promise(r=>setImmediate(r));cancel=true;release();await pending;assert.equal(await store.loadLocalRide('f'),null);delayDetails=null;cancel=false
 failNetwork=true;await assert.rejects(restoreMyRides('owner',job),/Offline/);assert.equal((await store.listLocalRides()).length,6);failNetwork=false;await restoreMyRides('owner',job);assert(await store.loadLocalRide('f'))
 console.log('PASS full/summary restore, original speeds/altitude/breaks, ownership, malformed/mismatched backups, insert-only protection, discard tombstones, index-write recovery, pagination, duplicates, older detail backup, cancellation, offline retry and retained progress')
})().catch(e=>{console.error(e);process.exitCode=1})
