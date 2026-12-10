const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {patch}=require('../plugins/ride-monitor/withRideMonitor.cjs')
const src=path.dirname(require.resolve('expo-location/package.json'))
const target=fs.mkdtempSync(path.join(os.tmpdir(),'cyclebud-hook-'))
const base='android/src/main/java/expo/modules/location'
try{
 fs.cpSync(path.join(src,'android'),path.join(target,'android'),{recursive:true})
 patch(target);patch(target)
 const consumer=fs.readFileSync(path.join(target,base,'taskConsumers/LocationTaskConsumer.kt'),'utf8')
 assert.equal(consumer.split('CycleBudReceipt.capture').length,2)
 assert(consumer.indexOf('CycleBudReceipt.capture')<consumer.indexOf('deferLocations(locations)'))
 const watch=fs.readFileSync(path.join(target,base,'services/CycleBudWatch.kt'),'utf8');assert(!watch.includes('__INTERRUPT__'));assert(watch.includes('age>=20'))
 const mod=fs.readFileSync(path.join(target,base,'LocationModule.kt'),'utf8')
 for(const action of ['begin','seal','finish','next','ack','status'])assert.equal(mod.split('AsyncFunction("cycleBud'+action+'")').length,2)
 const svc=path.join(target,base,'services/LocationTaskService.kt');fs.appendFileSync(svc,'\n// other implementation\n')
 assert.throws(()=>patch(target),/Unrecognized Expo source/)
 console.log('PASS one native consumer hook before Expo deferral; second application idempotent; unknown Expo source refused; native watchdog and receipt bridge wired')
}finally{fs.rmSync(target,{recursive:true,force:true})}
