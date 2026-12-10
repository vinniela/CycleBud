// Real JS handoff + SQLite SQL extracted from the Android helper. No claim of Android execution.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cb-replay-')), filename=path.join(temp,'spool.db')
let db=new DatabaseSync(filename),ride,failSave=false,failAck=false
const code=fs.readFileSync(path.join(__dirname,'../plugins/ride-monitor/CycleBudReceipt.kt'),'utf8')
const sql=[...code.matchAll(/d?b?\.execSQL\("(CREATE TABLE [^"]+)"/g)].map(m=>m[1]);assert.equal(sql.length,2);sql.forEach(q=>db.exec(q))
const select=code.match(/rawQuery\("(SELECT seq,received,payload [^"]+)"/)[1]
const o={rideId:'ride-one',userId:'user-one',acceptAfter:1000}
const bridge={cycleBudseal(){},cycleBudfinish(){},cycleBudstatus(){},cycleBudbegin(){},async cycleBudnext(id,epoch){const r=db.prepare(select).get(id,epoch);return r?JSON.stringify({seq:r.seq,received:r.received,points:JSON.parse(r.payload)}):null},async cycleBudack(id,epoch,seq){if(failAck){failAck=false;throw Error('Ack interrupted')}db.prepare('DELETE FROM receipt WHERE ride=? AND epoch=? AND seq=?').run(id,epoch,seq)}}
const disk=new Map(),original=Module._load
Module._load=function(n,p,m){
 if(n==='react-native')return {Platform:{OS:'android'}}
 if(n==='expo-modules-core')return {requireOptionalNativeModule:()=>bridge}
 if(n.endsWith('/rideDiagnosticJournal'))return {journalEvent(){}}
 if(n.endsWith('/localRideStore'))return {loadLocalRide:async()=>structuredClone(ride),saveLocalRide:async x=>{if(failSave){failSave=false;throw Error('Checkpoint interrupted')}ride=structuredClone(x);return ride}}
 if(n==='@react-native-async-storage/async-storage')return {getItem:async k=>disk.get(k)??null,setItem:async(k,v)=>disk.set(k,v),removeItem:async k=>disk.delete(k)}
 return original.call(this,n,p,m)
}
const ingest=pts=>db.prepare('INSERT INTO receipt(ride,epoch,received,payload) VALUES(?,?,?,?)').run(o.rideId,o.acceptAfter,5000,JSON.stringify(pts))
const point=(t)=>({latitude:0,longitude:0,timestamp:t,accuracyM:2})
const {recordingHealth}=require('../src/domain/rides/recordingHealth.ts'),{recordingReport}=require('../src/domain/rides/recordingDiagnostics.ts')
async function main(){
 const replay=()=>require('../src/services/location/nativeReceipts.ts').replayNative(o,true)
 ride=require('../src/domain/rides/factory.ts').createLocalRide({userId:o.userId});Object.assign(ride,{id:o.rideId,lifecycle:'active',startedAt:new Date(1000).toISOString()})
 ingest([point(1200),point(999),point(1100),point(1100),{...point(1300),latitude:95}]);failSave=true;await assert.rejects(replay,/Checkpoint interrupted/)
 assert.equal(db.prepare('SELECT count(*) AS n FROM receipt').get().n,1)
 db.close();db=new DatabaseSync(filename);failAck=true;await assert.rejects(replay,/Ack interrupted/)
 assert.deepEqual(ride.points.map(p=>[p.timestamp,p.sequence]),[[1100,1],[1200,2]])
 delete require.cache[require.resolve('../src/services/location/nativeReceipts.ts')];await replay()
 assert.equal(ride.recordingDiagnostics.delivered,5);assert.equal(ride.recordingDiagnostics.invalid,1);assert.equal(ride.recordingDiagnostics.duplicateOrOlder,1);assert.equal(ride.recordingDiagnostics.beforeSession,1)
 assert.equal(db.prepare('SELECT count(*) AS n FROM receipt').get().n,0)
 ingest([point(1400)]);const owner=ride.userId;ride.userId='other';await assert.rejects(replay,/owner unavailable/);ride.userId=owner;await replay()
 assert.equal(ride.points.length,3);assert.deepEqual(ride.points.map(p=>p.sequence),[1,2,3])
 const health=(age,checks)=>recordingHealth(ride,true,1000,1400+age*1000,{servicesEnabled:true,permissionGranted:true,...checks}).state
 assert.equal(health(1),'RECORDING_HEALTHY');assert.equal(health(5),'GPS_DELIVERY_DEGRADED');assert.equal(health(10),'GPS_DELIVERY_DEGRADED');assert.equal(health(20),'RECORDING_INTERRUPTED');assert.equal(health(1,{recovering:true}),'RECOVERING');assert.equal(health(1,{error:'failed'}),'RECORDING_INTERRUPTED');assert.equal(health(1,{serviceRunning:false}),'SERVICE_DEGRADED');assert.equal(health(1,{servicesEnabled:false}),'GPS_UNAVAILABLE')
 const rep=JSON.parse(recordingReport({...ride,points:[ride.points[0],ride.points[2]]},null,null))
 assert.deepEqual(rep.pipeline.missingSequences,[{from:2,to:2}]);assert.equal(rep.coverage.classification,'incomplete_interval_evidence');assert(!JSON.stringify(rep).includes('latitude'))
 console.log('PASS file-backed SQLite receipt survives reopen; failed checkpoint and failed ack retry once; malformed, stale, out-of-order, duplicate and wrong-owner handling')
 console.log('PASS 5/10/20 health escalation, recovery, storage error, missing service/provider, sequence gap, incomplete interval evidence and export privacy')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{db.close();fs.rmSync(temp,{recursive:true,force:true})})
