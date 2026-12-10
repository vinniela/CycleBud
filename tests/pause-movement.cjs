const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const {initialReminder,observePausedMovement}=require('../src/domain/reminders/pauseReminder.ts')
const cfg={enabled:true,interval:120000,method:'both'},t=100000,p=(i,metres=i*30,accuracyM=5)=>({timestamp:t+i*10000,latitude:0,longitude:metres/111195,accuracyM,speedMps:3})
let s=initialReminder(),d
for(let i=0;i<100;i++){d=observePausedMovement(s,p(i,0),p(i).timestamp,cfg);s=d.state;assert(!d.alert)}
s=initialReminder();for(let i=0;i<4;i++){d=observePausedMovement(s,p(i),p(i).timestamp,cfg);s=d.state;if(i<3)assert(!d.alert)}assert(d.alert)
for(const interval of ['once',60000,120000,300000]){
 s=initialReminder();let alerts=[]
 for(let i=0;i<100;i++){d=observePausedMovement(s,p(i),p(i).timestamp,{...cfg,interval});s=d.state;if(d.alert)alerts.push(p(i).timestamp)}
 assert(alerts.length>=1);if(interval==='once')assert.equal(alerts.length,1);else for(let i=1;i<alerts.length;i++)assert(alerts[i]-alerts[i-1]>=interval)
}
s=initialReminder();for(let i=0;i<4;i++){d=observePausedMovement(s,p(i,i===1?20000:0),p(i).timestamp,cfg);s=d.state;assert(!d.alert)}
s=initialReminder();for(let i=0;i<8;i++){d=observePausedMovement(s,p(i,i*30,171),p(i).timestamp,cfg);s=d.state;assert(!d.alert)}
s=initialReminder();for(let i=0;i<4;i++){d=observePausedMovement(s,p(i),p(i).timestamp,cfg);s=d.state}
for(let i=4;i<14;i++){d=observePausedMovement(s,p(i,90),p(i).timestamp,cfg);s=d.state;assert(!d.alert)}
assert(!['confirmed','reminder_active'].includes(s.phase))
const invalid=observePausedMovement(s,{...p(2),timestamp:NaN},t+200000,cfg);assert(!invalid.alert)
const gap=observePausedMovement(s,p(40),p(40).timestamp,cfg);assert(!gap.alert);assert.equal(gap.state.samples.length,1)
assert(!observePausedMovement(s,p(50),p(50).timestamp,{...cfg,enabled:false}).alert)
console.log('PASS stationary drift, sustained movement, once/1/2/5-minute repeats, isolated jumps, poor accuracy, stopping, invalid time, long gaps and disablement')
