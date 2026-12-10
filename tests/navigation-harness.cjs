const fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
let slots=[],cursor=0,effects=[],appListeners=[],authListener
const state={recoverable:null,reviewed:true,primary:null,usePrimary:true,created:0,storageError:false,userId:'owner',readGate:null}
const original=Module._load
const screens=['MaintenanceScreen','AuthScreen','HomeScreen','ExploreScreen','ProfileScreen','GarageScreen','RideScreen','RideHistoryScreen','CloudRidesScreen','CountyAnalysisScreen','CountyMapScreen','RecordingSettings','SyncQueueScreen','UpcomingScreen']
Module._load=function(n,p,m){
 if(n==='react')return {
  useState(v){const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},
  useRef(v){const i=cursor++;return slots[i]??(slots[i]={current:v})},
  useCallback(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j]))slots[i]={deps,fn};return slots[i].fn},
  useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn()})}}
 }
 if(n==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
 if(n==='react-native')return {StyleSheet:{create:x=>x},View:'View',Text:'Text',Pressable:'Pressable',BackHandler:{addEventListener(){return {remove(){}}}},AppState:{addEventListener(_,fn){appListeners.push(fn);return {remove(){appListeners=appListeners.filter(f=>f!==fn)}}}}}
 if(n==='react-native-safe-area-context')return {SafeAreaProvider:'SafeAreaProvider',SafeAreaView:'SafeAreaView',initialWindowMetrics:null}
 if(n==='expo-observe')return {ObserveRoot:'ObserveRoot',Observe:{reportError(){}},useObserve(){return {markInteractive(){}}}}
 if(n==='expo-notifications')return {async getLastNotificationResponseAsync(){return null},addNotificationResponseReceivedListener(){return {remove(){}}}}
 if(n.endsWith('/auth/auth'))return {async getInitialSession(){return {user:{id:state.userId}}},subscribeToAuth(fn){authListener=fn;return ()=>{}}}
 if(n.endsWith('/localRideStore'))return {async findRecoverableRide(user){if(state.readGate)await state.readGate;if(state.storageError)throw Error('Storage unavailable');return state.recoverable?.userId===user?state.recoverable:null},async loadLocalRide(){return state.recoverable}}
 if(n.endsWith('/riderPreferences'))return {async loadRiderPreferences(){return {setupReviewed:state.reviewed,primaryBikeId:state.primary?.id??null,usePrimary:state.usePrimary}}}
 if(n.endsWith('/garage/garage'))return {async loadCachedBikes(){return state.primary?[state.primary]:[]}}
 if(n.endsWith('/factory'))return {createLocalRide(v){state.created++;return {...v,id:'new-'+state.created,lifecycle:'ready'}}}
 if(n.endsWith('/rideSync'))return {stopSyncQueue(){}}
 if(n.endsWith('/backgroundRideLocation'))return {subscribeToRideRecording(){return ()=>{}},async readBackgroundRide(seed){return {ride:state.recoverable??seed,registered:true}},recordingErrorMessage(e){return e.message}}
 const name=n.split('/').at(-1)
 if(screens.includes(name)||name==='AppShell')return {[name]:name}
 return original.call(this,n,p,m)
}
const App=require('../App.tsx').default
let tree
function render(){
 cursor=0;const app=App();let result=app.props.children.type()
 if(typeof result?.type==='function'&&result.type.name==='MvpNavigator')result=result.type(result.props)
 tree=result
 for(const fn of effects.splice(0))fn()
 return screen()
}
function all(t){if(!t||typeof t!=='object')return [];return [t,...[t.props?.children].flat(Infinity).flatMap(all)]}
function screen(){return all(tree).find(t=>screens.includes(t.type)||t.type==='AuthScreen')??tree}
function shell(){return all(tree).find(t=>t.type==='AppShell')}
const settle=()=>new Promise(r=>setImmediate(r))
function active(){for(const fn of [...appListeners])fn('active')}
function signOut(){authListener('SIGNED_OUT',null)}
module.exports={state,render,screen,shell,settle,active,signOut}

