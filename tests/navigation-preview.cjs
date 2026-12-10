const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
const {directionsUrl,parseRoute,validCoordinate,fixIsFresh}=require('../src/features/navigationLab/navigation.ts')
assert.match(directionsUrl('pk.test',[36,-1],[37,-2]),/mapbox\/cycling\/36,-1;37,-2/)
assert.throws(()=>directionsUrl('sk.secret',[36,-1],[37,-2]));assert(!validCoordinate([999,0]));assert(!validCoordinate([0,NaN]));assert.throws(()=>parseRoute({code:'NoRoute',routes:[]}));assert.throws(()=>parseRoute({code:'Ok',routes:[{distance:2}]}))
const route={distance:100,duration:30,geometry:{type:'LineString',coordinates:[[36,-1],[36.01,-1]]},legs:[{steps:[{distance:100,maneuver:{instruction:'Continue',location:[36,-1]}}]}]}
assert.equal(parseRoute({code:'Ok',routes:[route]}),route);assert(fixIsFresh(1000,5,5000));assert(!fixIsFresh(1000,5,20000));assert(!fixIsFresh(1000,null,5000));assert(!fixIsFresh(6000,5,5000))
let slots=[],cursor=0,effects=[],tree,stateListener,fetches=0
const hooks={useState(v){const i=cursor++;if(!(i in slots))slots[i]=v;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef(v){const i=cursor++;return slots[i]??(slots[i]={current:v})},useMemo(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((d,j)=>old.deps[j]!==d))slots[i]={deps,value:fn()};return slots[i].value},useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((d,j)=>old.deps[j]!==d)){old?.cleanup?.();slots[i]={deps};effects.push(()=>slots[i].cleanup=fn())}}}
const load=Module._load
Module._load=function(n,p,m){if(n==='react')return hooks;if(n==='react/jsx-runtime')return{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};if(n==='react-native')return{Image:'Image',View:'View',Text:'Text',StyleSheet:{create:x=>x},AppState:{addEventListener(_,f){stateListener=f;return{remove(){}}}}};if(n==='react-native-webview')return{WebView:'WebView'};return load.call(this,n,p,m)}
process.env.EXPO_PUBLIC_MAPBOX_TOKEN='pk.test'
let {NavigationPanel}=require('../src/features/navigationLab/NavigationPanel.tsx')
const now=Date.now(),ride={id:'r',lifecycle:'active',createdAt:new Date(now-20000).toISOString(),points:[{longitude:36,latitude:-1,timestamp:now,accuracyM:5}]}
const immutable=JSON.stringify(ride),props={ride,now,acceptAfter:now-1000}
function render(p=props){cursor=0;tree=NavigationPanel(p);for(const f of effects.splice(0))f();return tree}
function nodes(t=tree){return !t||typeof t!=='object'?[]:[t,...[t.props?.children].flat(Infinity).filter(x=>x!=null).flatMap(nodes)]}
function text(t=tree){if(typeof t==='string'||typeof t==='number')return String(t);return !t||typeof t!=='object'?'':[t.props?.children].flat(Infinity).filter(x=>x!=null).map(text).join(' ')}
const button=t=>{const n=nodes().find(n=>n.props?.title===t);assert(n,'button '+t);return n.props}
const pin=(x=36.01)=>nodes().find(n=>n.type==='WebView').props.onMessage({nativeEvent:{data:JSON.stringify({pin:[x,-1]})}})
const settle=()=>new Promise(r=>setImmediate(r))
const realTimer=setTimeout;global.setTimeout=(f,ms,...a)=>realTimer(f,ms===12000?20:ms,...a)
function cleanup(){for(const s of slots)s?.cleanup?.();slots=[];effects=[];cursor=0}
;(async()=>{
 global.fetch=async()=>{fetches++;return{ok:true,json:async()=>({code:'Ok',routes:[route]})}}
 render();assert.equal(fetches,0);assert(!nodes().some(n=>n.type==='WebView'));button('Open optional map').onPress();render();render();assert(nodes().some(n=>n.type==='Image'));assert(!nodes().some(n=>n.type==='WebView'));button('Open interactive route map').onPress();render();nodes().find(n=>n.type==='WebView').props.onMessage({nativeEvent:{data:'{"ready":true}'}});render();pin();render();assert.equal(button('Preview cycling route').disabled,false)
 button('Preview cycling route').onPress();button('Preview cycling route').onPress();await settle();render();assert.equal(fetches,1);assert.match(text(),/0.10\s+km planned/);button('Review turn instructions').onPress();render();assert.match(text(),/Continue/);button('Stop instructions · keep recording').onPress();render();assert.doesNotMatch(text(),/Manual instruction/)
 render({...props,now:now+30000});assert.equal(button('Preview cycling route').disabled,true);button('Preview cycling route').onPress();assert.equal(fetches,1)
 render({...props,ride:{...ride,lifecycle:'paused'}});assert.equal(button('Preview cycling route').disabled,true)
 render();let resolve;global.fetch=()=>{fetches++;return new Promise(r=>resolve=r)};button('Preview cycling route').onPress();pin(36.02);resolve({ok:true,json:async()=>({code:'Ok',routes:[route]})});await settle();render();assert.doesNotMatch(text(),/0.10\s+km planned/)
 global.fetch=async()=>{throw Error('Offline')};button('Preview cycling route').onPress();await settle();render();assert.match(text(),/Offline/);assert.equal(button('Preview cycling route').disabled,false)
 global.fetch=(_,o)=>new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(Error('aborted'))));button('Preview cycling route').onPress();await new Promise(r=>realTimer(r,35));render();assert.match(text(),/Request timed out/);assert.equal(button('Preview cycling route').disabled,false)
 button('Preview cycling route').onPress();stateListener('background');await settle();render();assert.match(text(),/Recording is unchanged/);assert.equal(button('Preview cycling route').disabled,false)
 assert.equal(JSON.stringify(ride),immutable)
 cleanup();delete require.cache[require.resolve('../src/features/navigationLab/NavigationPanel.tsx')];process.env.EXPO_PUBLIC_MAPBOX_TOKEN='';NavigationPanel=require('../src/features/navigationLab/NavigationPanel.tsx').NavigationPanel;render();button('Open optional map').onPress();render();assert.match(text(),/Map setup needed/);assert(!nodes().some(n=>n.type==='WebView'));assert.equal(button('Preview cycling route').disabled,true)
 const ui=fs.readFileSync('src/features/navigationLab/NavigationPanel.tsx','utf8');assert(!/startLocationUpdatesAsync|watchPositionAsync|\.command\(|startBackgroundRide/.test(ui));assert(ui.includes('geolocationEnabled={false}'))
 console.log('PASS token/route validation, explicit map opt-in, current-fix guard, duplicate request lock, stale response fencing, offline/timeout recovery, background cancellation, no recorder mutation and missing-token fallback (mocked provider)')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{cleanup();global.setTimeout=realTimer})
