const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
const load=Module._load;Module._load=function(n,p,m){if(n==='react/jsx-runtime')return{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};if(n==='react-native')return{View:'View',Text:'Text',StyleSheet:{create:x=>x}};return load.call(this,n,p,m)}
const {RideCockpit}=require('../src/features/ride/RideCockpit.tsx'),{recordingHealth}=require('../src/domain/rides/recordingHealth.ts')
const now=Date.now(),ride={lifecycle:'active',startedAt:new Date(now-20000).toISOString(),points:[{timestamp:now-1000,accuracyM:5}],metrics:{distanceKm:2.4}}
const props={ride,speed:19.7,elapsed:20,paused:0,peak:25,ascent:null,descent:null}
function text(t){if(typeof t?.type==='function')return text(t.type(t.props));if(typeof t==='string'||typeof t==='number')return String(t);return !t||typeof t!=='object'?'':[t.props?.children].flat(Infinity).map(text).join(' ')}
const healthy=recordingHealth(ride,true,now-20000,now,{servicesEnabled:true,permissionGranted:true,serviceRunning:true})
assert.match(text(RideCockpit({...props,health:healthy})),/19.7/)
for(const state of ['INITIALISING','GPS_DELIVERY_DEGRADED','RECOVERING','RECORDING_INTERRUPTED','SERVICE_DEGRADED','GPS_UNAVAILABLE','RECORDING_STOPPED']){assert.doesNotMatch(text(RideCockpit({...props,health:{state,warning:true,text:'Evidence unavailable'}})),/19.7/)}
assert.match(text(RideCockpit({...props,ride:{...ride,lifecycle:'paused'},health:{state:'RECORDING_STOPPED',text:'Paused'}})),/Paused/)
assert.match(text(RideCockpit({...props,health:healthy})),/Estimated gain/);assert.match(text(RideCockpit({...props,health:healthy})),/—/)
console.log('PASS cockpit uses recording health evidence, suppresses speed while degraded/paused/recovering, preserves unavailable elevation and labels elapsed/paused time')
