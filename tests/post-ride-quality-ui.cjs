const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const e of ['.ts','.tsx'])require.extensions[e]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
const original=Module._load
Module._load=function(n,p,m){
 if(n.endsWith('/sharing/RideRecap'))return {RideRecap:'RideRecap'}
 if(n.endsWith('/exportRecordingReport'))return {exportRecordingReport:async()=> '{}'}
 if(n.endsWith('/sharing/RideRecap'))return {RideRecap:'RideRecap'}
 if(n==='react')return {useEffect(){},useMemo(fn){return fn()},useState(v){return [v,()=>{}]}}
 if(n==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
 if(n==='react-native')return {BackHandler:{addEventListener:()=>({remove(){}})},Button:'Button',Linking:{},Platform:{OS:'android'},StatusBar:'StatusBar',ScrollView:'ScrollView',Share:{},StyleSheet:{create:x=>x},Text:'Text',View:'View'}
 if(n==='react-native-webview')return {WebView:'WebView'}
 if(n==='./RideCounties')return {RideCounties:'RideCounties'}
 if(n.endsWith('/rideDiagnosticJournal'))return {readDiagnosticJournal:async()=>null}
 if(n==='../../domain/rides/recordingDiagnostics')return {recordedGaps:()=>[],recordingCoverage:()=>({missingIntervals:[]})}
 if(n==='../../domain/rides/elevation')return {elevationAnalysis:()=>({used:0,breaks:[]})}
 if(n==='../../domain/rides/displayRoute')return {displayRoute:()=>({coordinates:[]})}
 if(n==='../../domain/rides/speedMap')return {speedMap:()=>({edges:[],peak:0})}
 if(n==='./elevationChartHtml')return {elevationChartHtml:()=>''}
 if(n==='../maps/routeHtml')return {buildRouteHtml:()=>''}
 return original.call(this,n,p,m)
}
const {PostRideAnalysis}=require('../src/features/analysis/PostRideAnalysis.tsx')
const start=100000,p=(longitude,t)=>({latitude:-1.28,longitude,timestamp:start+t*1000,speedMps:2,accuracyM:5})
const ride={id:'ride',lifecycle:'review',syncState:'local',createdAt:new Date(start).toISOString(),startedAt:new Date(start).toISOString(),endedAt:new Date(start+6000).toISOString(),distanceMethod:'segments_v2',recordingBreaks:[],recordingBreaksComplete:true,points:[p(36.82,0),p(36.83,3)],metrics:{distanceKm:1,durationSec:6,pausedTimeSec:0}}
const noop=()=>{},props={ride,busy:false,message:'Ready',recordingError:null,verificationText:null,onSave:noop,onSync:noop,onVerify:noop,onMap:noop,onDiscard:noop,onClose:noop,closeLabel:'Close'}
function text(t){if(typeof t==='string'||typeof t==='number')return String(t);if(!t||typeof t!=='object')return '';return [t.props?.children].flat(Infinity).map(text).join(' ')}
const result=text(PostRideAnalysis(props));assert.match(result,/Review this route/);assert.match(result,/No points were removed/);assert.match(result,/stored maximum can differ/);assert(result.indexOf('Review this route')<result.indexOf('Save your ride'))
const normal=text(PostRideAnalysis({...props,ride:{...ride,points:[p(36.82,0),p(36.8201,3)]}}));assert.doesNotMatch(normal,/Review this route/)
console.log('PASS route quality warning appears only on high implied-speed segments; explains filtered peak and preserves review')
