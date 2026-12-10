const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const ts = require('typescript')
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename)
const { recordingHealth } = require('../src/domain/rides/recordingHealth.ts')
const ride = { lifecycle: 'active', startedAt: new Date(1000).toISOString(), points: [] }
assert.match(recordingHealth(ride,true,1000,12000).text,/Waiting for GPS/)
assert.equal(recordingHealth(ride,true,1000,61000).warning,true)
assert.equal(recordingHealth(ride,false,1000,2000).warning,true)
ride.points=[{timestamp:5000,accuracyM:5}]
assert.equal(recordingHealth(ride,true,1000,6000).warning,false)
assert.equal(recordingHealth(ride,true,1000,65000).warning,true)
// A restart/resume must not display a pre-restart point as current-session GPS.
assert.match(recordingHealth(ride,true,100000,101000).text,/Waiting for GPS/)
assert.equal(recordingHealth(ride,true,100000,160000).warning,true)
assert.equal(recordingHealth({...ride,lifecycle:'paused'},false,null,999999).warning,false)
assert.equal(recordingHealth({...ride,lifecycle:'saved'},false,null,999999).warning,false)
console.log('PASS first fix, stale threshold, missing registration, new session, paused and saved states')
const platform={OS:'android',Version:34}
let granted=false, decision='denied', requests=0, checks=0, enabled=true, accuracy='fine', background='granted'
const original=Module._load
Module._load=function(name,parent,main) {
 if(name==='react-native')return {Platform:platform,PermissionsAndroid:{
  PERMISSIONS:{POST_NOTIFICATIONS:'android.permission.POST_NOTIFICATIONS'},RESULTS:{GRANTED:'granted'},
  async check(){checks++;return granted},async request(){requests++;return decision}
 }}
 if(name==='expo-location')return {
  async getForegroundPermissionsAsync(){return {status:'granted',android:{accuracy}}},
  async getBackgroundPermissionsAsync(){return {status:background}},async hasServicesEnabledAsync(){return enabled}
 }
 return original.call(this,name,parent,main)
}
const {notificationAccess,readRecordingReadiness}=require('../src/services/location/recordingReadiness.ts')
async function main(){
 assert.equal(await notificationAccess(),'denied');assert.equal(requests,0)
 assert.equal(await notificationAccess(true),'denied');assert.equal(requests,1)
 decision='never_ask_again';assert.equal(await notificationAccess(true),'denied')
 decision='granted';assert.equal(await notificationAccess(true),'granted')
 granted=true;const before=requests;assert.equal(await notificationAccess(true),'granted');assert.equal(requests,before)
 platform.Version=32;const checked=checks;assert.equal(await notificationAccess(true),'check-settings');assert.equal(checks,checked)
 platform.OS='ios';assert.equal(await notificationAccess(true),'not-applicable')
 platform.OS='android';platform.Version=34
 enabled=false;assert.match((await readRecordingReadiness()).location,/off/)
 enabled=true;accuracy='coarse';assert.match((await readRecordingReadiness()).location,/Precise/)
 accuracy='fine';background='denied';assert.match((await readRecordingReadiness()).location,/Background/)
 background='granted';assert.equal((await readRecordingReadiness()).location,'Location permissions granted')
 console.log('PASS Android 13+ grant/deny/blocked requests, older Android/iOS guards and readiness checks')
}
main().catch(error=>{console.error(error);process.exitCode=1})
