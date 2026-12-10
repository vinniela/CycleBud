const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const disk=new Map();const fileStore=require('./diagnostic-file-mock.cjs');let fail=false
const load=Module._load
Module._load=function(name,parent,main){
 if(name==='@react-native-async-storage/async-storage')return {async getItem(k){return disk.get(k)??null},async setItem(k,v){if(fail){fail=false;throw Error('disk unavailable')}disk.set(k,v)},async removeItem(k){disk.delete(k)}}
 if(name==='expo-file-system/legacy')return fileStore
 if(name==='react-native')return {AppState:{currentState:'background'},Platform:{Version:34}}
 if(name==='expo-location')return {async hasStartedLocationUpdatesAsync(){return true},async hasServicesEnabledAsync(){return true},async getForegroundPermissionsAsync(){return {status:'granted'}},async getBackgroundPermissionsAsync(){return {status:'granted'}},async getProviderStatusAsync(){throw Error('provider unavailable')}}
 if(name==='expo-network')return {async getNetworkStateAsync(){return {type:'NONE',isConnected:false,isInternetReachable:false}}}
 return load.call(this,name,parent,main)
}
const path=require.resolve('../src/services/location/rideDiagnosticJournal.ts')
let service=require(path)
async function main(){
 for(let i=0;i<250;i++)service.journalEvent('ride',{at:i*3000,kind:'delivery',source:'location_task',receivedAt:i*3000,queueWaitMs:i===50?1500:1,saveMs:10,totalMs:15,success:true})
 let j=await service.readDiagnosticJournal('ride');assert.equal(j.eventCount,250);assert.equal(j.events.length,40);assert.equal(j.maxQueueWaitMs,1500);assert(j.interruptions.some(x=>x.queueWaitMs===1500))
 for(let i=0;i<200;i++)service.journalEvent('ride',{at:1000000+i,kind:'interval_start',source:'resume_button'})
 j=await service.readDiagnosticJournal('ride');assert.equal(j.controlEvents.length,80);assert.equal(j.interruptions.length,160)
 fileStore.failNextWrite();service.journalEvent('ride',{at:2000000,kind:'app_state',source:'test'})
 await service.readDiagnosticJournal('ride');service.journalEvent('ride',{at:2000001,kind:'app_state',source:'test'})
 j=await service.readDiagnosticJournal('ride');assert.equal(j.journalWriteFailures,1)
 delete require.cache[path];service=require(path);assert.equal((await service.readDiagnosticJournal('ride')).eventCount,j.eventCount)
 service.captureDiagnosticSnapshot('ride','task','test',true);await new Promise(resolve=>setImmediate(resolve));j=await service.readDiagnosticJournal('ride')
 const snapshot=j.events.at(-1);assert.equal(snapshot.registrationObserved,true);assert.equal(snapshot.foregroundPermission,'granted');assert.equal(snapshot.gpsAvailable,undefined)
 assert.equal(snapshot.platformVersion,'34');assert(!JSON.stringify(j).includes('provider unavailable'))
 assert.equal(snapshot.networkType,'NONE');assert.equal(snapshot.networkConnected,false)
 disk.set('@cyclebud/diagnostics/legacy/v2',JSON.stringify(j));service.journalEvent('legacy',{at:3000000,kind:'app_state',source:'test'});await service.readDiagnosticJournal('legacy');assert(!disk.has('@cyclebud/diagnostics/legacy/v2'));assert(fileStore.files.has('file:///documents/ride-diagnostics/legacy.json'))
 for(let i=0;i<25;i++){service.journalEvent('retention-'+i,{at:i,kind:'app_state',source:'test'});await service.readDiagnosticJournal('retention-'+i)}
 assert.equal([...fileStore.files.keys()].filter(k=>k.endsWith('.json')).length,20)
 console.log('PASS bounded journal, slow callback retention, failed write recovery, module restart and partial health snapshots')
}
main().catch(e=>{console.error(e);process.exitCode=1})
