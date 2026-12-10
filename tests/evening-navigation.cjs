const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.tsx']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
let slots=[],cursor=0,effects=[],cleanups=[],back,alerts=[],closed=0,discarded=0,started=0,finished=0,discardPromise=Promise.resolve()
const hooks={useRef(v){const i=cursor++;return slots[i]??(slots[i]={current:v})},useState(v){const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},useMemo(fn){cursor++;return fn()},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(!old||deps.some((v,j)=>v!==old[j])){slots[i]=deps;effects.push(fn)}}}
const base={id:'ride',userId:'owner',lifecycle:'active',syncState:'local',createdAt:new Date().toISOString(),points:[],metrics:{distanceKm:1,durationSec:80,pausedTimeSec:0,movingTimeSec:80},recordingBreaks:[]}
const original=Module._load
Module._load=function(name,parent,main){
 if(name==='react')return hooks
 if(name==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
 if(name==='react-native')return {Button:'Button',View:'View',Text:'Text',ScrollView:'ScrollView',Platform:{OS:'android'},StatusBar:{currentHeight:24},StyleSheet:{create:x=>x},Alert:{alert(title,message,buttons){alerts.push({title,message,buttons})}},AppState:{currentState:'active',addEventListener(){return {remove(){}}}},BackHandler:{addEventListener(_,fn){back=fn;return {remove(){}}}}}
 if(name.endsWith('/backgroundRideLocation'))return {async readBackgroundRide(seed){return {ride:seed,registered:true,error:null}},subscribeToRideRecording(){return ()=>{}},async discardBackgroundRide(){discarded++;await discardPromise},async startBackgroundRide(){started++},async endBackgroundRide(){finished++},async saveBackgroundRide(){},recordingErrorMessage(e){return e.message}}
 if(name.endsWith('/rideSync'))return {async syncRide(){throw Error('Connection timed out. Your ride is still saved on this phone.')}}
 if(name.endsWith('/recordingReadiness'))return {async readRecordingReadiness(){return {location:'Location permissions granted',notifications:'granted'}}}
 if(name.endsWith('/RideReadyView'))return {RideReadyView:'RideReadyView'}
 if(name.endsWith('/PostRideAnalysis'))return {PostRideAnalysis:'PostRideAnalysis'}
 if(name.endsWith('/RouteMapScreen'))return {RouteMapScreen:'RouteMapScreen'}
 if(name.endsWith('/elevation'))return {elevationAnalysis:()=>({ascent:null,descent:null})}
 if(name.endsWith('/postRideAnalysis'))return {formatDuration(v){return String(v)},postRideAnalysis:()=>({peak:null})}
 if(name.endsWith('/metrics'))return {calculateRideTiming(r){return r.metrics},continuousDistanceKm(){return 0}}
 if(name.endsWith('/routeSegments'))return {prepareRoute(){return {segments:[]}}}
 if(name.endsWith('/recordingDiagnostics'))return {recordedGaps(){return []}}
 if(name.endsWith('/liveSpeed'))return {liveSpeed(){return {kmh:4,label:'GPS speed'}}}
 if(name.endsWith('/recordingHealth'))return {recordingHealth(){return {text:'Recording'}}}
 if(name.startsWith('../')&&!name.endsWith('RideScreen.tsx'))return {}
 return original.call(this,name,parent,main)
}
const {RideScreen}=require('../src/features/ride/RideScreen.tsx')
function render(ride){cursor=0;const tree=RideScreen({session:{user:{id:'owner'}},initialRide:ride,onClose(){closed++}});for(const fn of effects.splice(0)){const cleanup=fn();if(cleanup)cleanups.push(cleanup)}return tree}
function reset(){for(const c of cleanups)c();slots=[];cursor=0;effects=[];cleanups=[];alerts=[];closed=discarded=started=finished=0;discardPromise=Promise.resolve()}
const settle=()=>new Promise(r=>setImmediate(r))
function find(tree,title){if(!tree||typeof tree!=='object')return null;if(tree.props?.title===title)return tree;for(const child of [tree.props?.children].flat(Infinity)){const found=find(child,title);if(found)return found}return null}
;(async()=>{
 let tree=render(base);await settle();tree=render(base);assert.equal(back(),true);assert.equal(closed,1);assert.equal(finished,0);assert.equal(discarded,0)
 reset();const paused={...base,lifecycle:'paused'};tree=render(paused);await settle();tree=render(paused);find(tree,'Discard Ride').props.onPress();assert.equal(discarded,0);assert.equal(alerts.at(-1).buttons[0].text,'Keep Ride');assert.equal(closed,0)
 let release;discardPromise=new Promise(r=>release=r);alerts.at(-1).buttons[1].onPress();assert.equal(discarded,1);back();assert.equal(closed,0)
 find(tree,'Discard Ride').props.onPress();assert.equal(discarded,1);release();await settle();assert.equal(closed,1)
 reset();const review={...base,lifecycle:'review'};render(review);await settle();tree=render(review);assert.equal(tree.type,'PostRideAnalysis');back();assert.equal(closed,0);assert.match(alerts.at(-1).title,/not saved/);assert.equal(discarded,0)
 alerts.at(-1).buttons[1].onPress();assert.match(alerts.at(-1).title,/Discard/);assert.equal(discarded,0)
 alerts.at(-1).buttons[1].onPress();await settle();assert.equal(discarded,1);assert.equal(closed,1)
 reset();const saved={...base,lifecycle:'saved',syncState:'synced'};render(saved);await settle();tree=render(saved);tree.props.onSync();await settle();tree=render(saved);assert.equal(tree.props.busy,false);assert.match(tree.props.message,/Connection timed out/);tree.props.onMap();tree=render(saved);assert.equal(tree.type,'RouteMapScreen');back();tree=render(saved);assert.equal(tree.type,'PostRideAnalysis');assert.equal(closed,0);back();assert.equal(closed,1)
 reset();tree=render(base);await settle();tree=render(base);find(tree,'End Ride').props.onPress();assert.equal(finished,0);alerts.at(-1).buttons[1].onPress();await settle();assert.equal(finished,1)
 reset();console.log('PASS sync timeout releases UI controls, active Back leaves recording untouched, discard cancel does nothing, confirmed discard is guarded while busy, review Back warns, map Back returns to summary, Finish requires confirmation')
})().catch(e=>{reset();console.error(e);process.exitCode=1})
