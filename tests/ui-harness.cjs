const fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
let slots=[],cursor=0,effects=[],clean=false,tree,queueListeners=[],recordListeners=[],startCalls=0,stopCalls=0
const bike={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',user_id:'owner',name:'Daily commuter',type:'commuter',brand:null,model:null}
const ride={id:'example-ride',userId:'owner',title:'Morning ride',lifecycle:'saved',syncState:'pending',createdAt:'2026-10-26T05:00:00.000Z',startedAt:'2026-10-26T05:00:00.000Z',bikeId:bike.id,bikeName:bike.name,points:[{timestamp:1},{timestamp:2}],metrics:{distanceKm:12.48}}
function empty(){return {total:0,attempted:0,synced:0,failed:0,remaining:0,items:[],stoppedReason:'completed',busy:false,currentRideId:null,stopRequested:false,error:null}}
const data={bike,ride,recoverable:null,pending:2,queue:empty(),storageError:false,preferenceError:false,prefs:{primaryBikeId:bike.id,usePrimary:true,setupReviewed:true},signOutOrder:[],chosen:[],closed:0}
require.extensions['.png']=(m,f)=>{m.exports=f}
const original=Module._load
const hooks={
 useState(value){const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],next=>{if(clean)throw Error('State update after unmount');slots[i]=typeof next==='function'?next(slots[i]):next}]},
 useRef(value){const i=cursor++;return slots[i]??(slots[i]={current:value})},
 useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn()})}},
 useCallback(fn){return fn}
}
Module._load=function(n,p,m){
 if(n==='./ProfileEditor')return {ProfileEditor:'ProfileEditor'}
 if(n.endsWith('/riderProfile'))return {loadRiderProfile:async()=>null,readProfileDraft:async()=>null}
 if(n.endsWith('/removeEmptyRide'))return {}
 if(n==='react')return hooks
 if(n==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
 if(n==='react-native')return {useWindowDimensions:()=>({width:360,fontScale:1}),Image:'Image',ScrollView:'ScrollView',FlatList:'FlatList',View:'View',Text:'Text',Pressable:'Pressable',StatusBar:'StatusBar',Platform:{OS:'android'},StyleSheet:{create:x=>x},BackHandler:{addEventListener(){return {remove(){}}}},AppState:{addEventListener(){return {remove(){}}}}}
 if(n==='react-native-safe-area-context')return {SafeAreaView:'View'}
 if(n==='expo-network')return {addNetworkStateListener(){return {remove(){}}},async getNetworkStateAsync(){return {isConnected:false}}}
 if(n.endsWith('/riderPreferences'))return {async loadRiderPreferences(){return {...data.prefs}},async updateRiderPreferences(_,patch){if(data.preferenceError)throw Error('Preference write failed');data.prefs={...data.prefs,...patch};return data.prefs}}
 if(n.endsWith('/garage/garage'))return {async loadCachedBikes(){if(data.bikeCacheError)throw Error('Garage cache unavailable');return [bike]}}
 if(n.endsWith('/localRideStore'))return {
  async listLocalRides(){if(data.storageError)throw Error('Storage unavailable');if(data.previewRides)return data.previewRides;return [data.recoverable?{...data.recoverable,id:ride.id}:ride].map(r=>({...r,updatedAt:r.createdAt}))},
  async findRecoverableRide(){if(data.storageError)throw Error('Storage unavailable');return data.recoverable},
  async listSyncCandidates(){if(data.storageError)throw Error('Storage unavailable');return Array.from({length:data.pending},()=>ride)},
  async listRecentLocalRides(){return [ride]},async loadLocalRide(){return ride}
 }
 if(n.endsWith('/rideSync'))return {
  getSyncQueueSnapshot(){return structuredClone(data.queue)},subscribeToSyncQueue(fn){queueListeners.push(fn);return ()=>{queueListeners=queueListeners.filter(f=>f!==fn)}},
  async syncPendingRides(){startCalls++},stopSyncQueue(){stopCalls++}
 }
 if(n.endsWith('/passport/countyAnalysis'))return {getCountyAnalysis:async()=>Array.from({length:47},(_,i)=>({name:'County '+i,distanceKm:i===2?2:0,visited:i===0}))}
 if(n.endsWith('/passport/passport'))return {async getPassportSummary(){return {visitedCount:1,totalCount:47,rows:Array.from({length:47},(_,i)=>({visited:i===0}))}}}
 if(n.endsWith('/backgroundRideLocation'))return {
  async readBackgroundRide(seed){return {ride:data.recoverable??seed,registered:true,servicesEnabled:true,permissionGranted:true,serviceRunning:true,error:null,acceptAfter:Date.parse(seed.startedAt??seed.createdAt)}},
  subscribeToRideRecording(fn){recordListeners.push(fn);return ()=>{recordListeners=recordListeners.filter(f=>f!==fn)}},
  recordingErrorMessage(e){return e.message},async stopRecordingForSignOut(){data.signOutOrder.push('pause')}
 }
 if(n.endsWith('/auth/auth'))return {async signOut(){data.signOutOrder.push('signOut')}}
 if(n.endsWith('/supabase/health'))return {async checkBackend(){return {backendReady:true,countyCount:47}}}
 return original.call(this,n,p,m)
}
function expand(t){
 if(!t||typeof t!=='object')return t
 if(Array.isArray(t))return t.map(expand)
 if(typeof t.type==='function')return expand(t.type(t.props))
 const props={...t.props}
 if(props.children!==undefined)props.children=[props.children].flat(Infinity).map(expand)
 if(t.type==='FlatList'){
  props.children=[expand(props.ListHeaderComponent),...(props.data??[]).map((item,index)=>expand(props.renderItem({item,index})))]
 }
 return {...t,props}
}
function render(Component,props){
 cursor=0;tree=expand(Component(props));for(const fn of effects.splice(0))fn();return tree
}
function all(t){if(!t||typeof t!=='object')return [];return [t,...[t.props?.children].flat(Infinity).flatMap(all)]}
function text(t){if(typeof t==='string'||typeof t==='number')return String(t);if(!t||typeof t!=='object')return '';return [t.props?.children].flat(Infinity).map(text).join(' ').replace(/\s+/g,' ')}
function action(title){return all(tree).find(t=>t.type==='Pressable'&&(t.props.accessibilityLabel===title||text(t).trim()===title))}
function emitQueue(){for(const fn of [...queueListeners])fn()}
function unmount(){for(const slot of slots)slot?.cleanup?.();clean=true}
function reset(){unmount();slots=[];cursor=0;effects=[];clean=false;queueListeners=[];recordListeners=[];data.recoverable=null;data.bikeCacheError=false;data.storageError=false;data.preferenceError=false;data.queue=empty();data.pending=2;data.prefs={primaryBikeId:bike.id,usePrimary:true,setupReviewed:true};data.signOutOrder=[];data.chosen=[];data.closed=0}
const settle=()=>new Promise(r=>setImmediate(r))
module.exports={data,render,expand,all,text,action,emitQueue,reset,unmount,settle,get startCalls(){return startCalls},get stopCalls(){return stopCalls}}

