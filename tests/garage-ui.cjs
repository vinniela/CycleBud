const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
let slots=[],cursor=0,effects=[],back,alerts=[],closed=0,choices=[],fetches=[],saves=[],updates=[],unmounted=false,lateStateWrites=0
const bike={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',user_id:'owner',name:'Commute',type:'commuter',brand:null,model:null}
const when='2026-10-24T12:00:00.000Z'
let prefs={primaryBikeId:null},preferenceFailure=false,saveFailure=false,retirementFailure=false
const snapshot={bikes:[bike],activity:[{bikeId:bike.id,distanceKm:12.5,rideCount:3}],activityAsOf:when}
const snapshotUI=(name,tree)=>{if(process.env.CYCLEBUD_UI_DIR)require('./garage-preview.cjs').save(name,tree)}
const draftDisk=new Map();
const original=Module._load
const hooks={
 useRef(value){const i=cursor++;return slots[i]??(slots[i]={current:value})},
 useState(value){const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],next=>{if(unmounted)lateStateWrites++;slots[i]=typeof next==='function'?next(slots[i]):next}]},
 useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn()})}}
}
const service={
 BIKE_TYPES:['road','commuter','other'],async loadCachedGarage(){return snapshot},
 fetchGarage(userId){return new Promise((resolve,reject)=>fetches.push({userId,resolve,reject}))},
 async saveBike(userId,draft){saves.push({userId,draft});if(saveFailure)throw Error('Connection timed out');return {...draft,user_id:userId}},
 async cacheSavedBike(){},
 async setBikeRetired(userId,id,retired){if(retirementFailure)throw Error('offline');return {...bike,id,user_id:userId,retired_at:retired?when:null}}
}
Module._load=function(name,parent,main){
 if(name==='@react-native-async-storage/async-storage')return {getItem:async k=>draftDisk.get(k)??null,setItem:async(k,v)=>draftDisk.set(k,v)}

 if(name==='../ui/DateField')return {DateField:'DateField'}
 if(name==='./MaintenanceScreen')return {MaintenanceScreen:'MaintenanceScreen'}
 if(name==='./ComponentScreen')return {ComponentScreen:'ComponentScreen'}
 if(name==='react')return hooks
 if(name==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
 if(name==='react-native')return {Pressable:'Pressable',Button:'Button',View:'View',Text:'Text',TextInput:'TextInput',ScrollView:'ScrollView',StatusBar:'StatusBar',StyleSheet:{create:x=>x},Alert:{alert(title,message,buttons){alerts.push({title,message,buttons})}},BackHandler:{addEventListener(_,fn){back=fn;return {remove(){}}}}}
 if(name.endsWith('/garage/garage'))return service
 if(name.endsWith('/riderPreferences'))return {
  async loadRiderPreferences(){return prefs},
  async updateRiderPreferences(userId,patch){updates.push({userId,patch});if(preferenceFailure)throw Error('disk full');return patch}
 }
 if(name.endsWith('/backgroundRideLocation'))return {recordingErrorMessage(e){return e.message}}
 if(name.endsWith('/rides/id'))return {createRideId(){return 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}}
 return original.call(this,name,parent,main)
}
const {GarageScreen}=require('../src/features/garage/GarageScreen.tsx')
const props={userId:'owner',choosing:false,onClose(){closed++},onChoose(b){choices.push(b)}}
function render(p=props){cursor=0;const tree=GarageScreen(p);for(const fn of effects.splice(0))fn();return tree}
function all(tree){if(!tree||typeof tree!=='object')return [];return [tree,...[tree.props?.children].flat(Infinity).flatMap(all)]}
function button(tree,title){const b=all(tree).find(t=>t.props?.title===title);assert(b,'Missing button '+title);return b}
function text(tree){if(typeof tree==='string'||typeof tree==='number')return String(tree);if(!tree||typeof tree!=='object')return '';return [tree.props?.children].flat(Infinity).map(text).join(' ').replace(/\s+/g,' ')}
const settle=()=>new Promise(r=>setImmediate(r))
function unmount(){for(const s of slots)if(s&&s.cleanup)s.cleanup();unmounted=true}
function reset(){unmount();slots=[];effects=[];fetches=[];saves=[];updates=[];alerts=[];choices=[];closed=0;unmounted=false;lateStateWrites=0;preferenceFailure=saveFailure=false;prefs={primaryBikeId:null}}
const live={...snapshot,activitySource:'live',profileError:null,activityError:null,cacheWarning:false}
;(async()=>{
 render();await settle();let tree=render()
 assert.match(text(tree),/12.50 km/);assert.match(text(tree),/Last confirmed totals/)
 assert.equal(button(tree,'Refresh Garage').props.disabled,true)
 fetches[0].resolve({...live,activitySource:'cached',activityError:'offline'})
 await settle();tree=render()
 assert.equal(button(tree,'Refresh Garage').props.disabled,false);assert.match(text(tree),/last confirmed copy/i);assert.match(text(tree),/12.50 km/)
 button(tree,'Refresh Garage').props.onPress();await settle()
 fetches[1].reject(Error('Failed refresh'));await settle();tree=render()
 assert.match(text(tree),/12.50 km/);assert.equal(button(tree,'Refresh Garage').props.disabled,false)
 snapshotUI('garage-cached',tree)
 console.log('PASS cached totals have a date; failed refresh retains totals and releases controls')
 button(tree,'Add Bicycle').props.onPress();tree=render()
 const input=all(tree).find(t=>t.props?.accessibilityLabel==='Bicycle name')
 input.props.onChangeText('New bike');tree=render()
 assert.equal(back(),true);await settle();tree=render();assert.match(text(tree),/Continue your draft/);snapshotUI('garage-draft-card',tree);button(tree,'Continue editing').props.onPress();tree=render();assert(button(tree,'Save Bicycle'))
 snapshotUI('garage-edit',tree)
 saveFailure=true;button(tree,'Save Bicycle').props.onPress();await settle();tree=render()
 assert.equal(saves.length,1);const draftId=saves[0].draft.id
 assert.match(text(tree),/Save not confirmed/);assert.equal(button(tree,'Save Bicycle').props.disabled,false)
 saveFailure=false;button(tree,'Save Bicycle').props.onPress();await settle();tree=render()
 assert.equal(saves.length,2);assert.equal(saves[1].draft.id,draftId);assert.match(text(tree),/New bike/)
 assert.match(text(tree),/No confirmed total for this bicycle/);assert.doesNotMatch(text(tree),/0.00 km/)
 console.log('PASS editing Back preserves draft, uncertain save retains stable draft ID and new bike has unavailable totals')
 button(tree,'Back to Garage').props.onPress();tree=render();button(tree,'View Commute').props.onPress();tree=render();
 snapshotUI('garage-details',tree)
 preferenceFailure=true;button(tree,'Set as Primary Bicycle').props.onPress();await settle();tree=render()
 assert.match(text(tree),/Primary bicycle was not changed/);assert.doesNotMatch(text(tree),/Commute · Primary/)
 preferenceFailure=false;button(tree,'Set as Primary Bicycle').props.onPress();await settle();tree=render()
 assert.match(text(tree),/Primary · active/);assert.equal(updates.at(-1).patch.primaryBikeId,bike.id);assert.equal(updates.at(-1).patch.usePrimary,true)
 console.log('PASS primary preference changes only after persistence succeeds')
 button(tree,'Retire Bicycle').props.onPress();assert.match(alerts.at(-1).message,/rides and recorded mileage/)
 retirementFailure=true;alerts.at(-1).buttons[1].onPress();await settle();tree=render();assert.match(text(tree),/Status change not confirmed/);assert(button(tree,'Retire Bicycle'))
 retirementFailure=false;button(tree,'Retire Bicycle').props.onPress();alerts.at(-1).buttons[1].onPress();await settle();tree=render()
 assert.match(text(tree),/Bicycle retired/);assert.match(text(tree),/12.50 km/);assert(button(tree,'Restore Bicycle'));snapshotUI('garage-retired',tree)
 button(tree,'Back to Garage').props.onPress();tree=render();assert(!all(tree).some(t=>t.props?.title==='View Commute'))
 button(tree,'Show Retired Bicycles').props.onPress();tree=render();button(tree,'View Commute').props.onPress();tree=render()
 button(tree,'Restore Bicycle').props.onPress();await settle();tree=render();assert(button(tree,'Retire Bicycle'));assert.match(text(tree),/Bicycle restored/)
 button(tree,'Components').props.onPress();tree=render();assert.equal(tree.type,'ComponentScreen');tree.props.onClose();tree=render();button(tree,'Edit Bicycle').props.onPress();tree=render();assert(!all(tree).some(t=>t.type==='DateField'));button(tree,'Ownership details · optional').props.onPress();tree=render();assert(all(tree).some(t=>t.type==='DateField'&&t.props.label==='Ownership date (optional)'))
 back();await settle();tree=render();assert(button(tree,'Edit Bicycle'));assert.match(text(tree),/Continue your draft/)
 back();tree=render();assert(button(tree,'View Commute'));assert.equal(closed,0)
 console.log('PASS retirement confirmation/error/restore retain mileage; archived list and nested Back behave correctly')
 reset();const choosing={...props,choosing:true};render(choosing);await settle();tree=render(choosing)
 snapshotUI('garage-choose',tree)
 const start=button(tree,'Use Commute')
 start.props.onPress();start.props.onPress();button(tree,'No bicycle').props.onPress()
 assert.equal(choices.length,1);assert.equal(choices[0].id,bike.id)
 unmount();fetches[0].resolve(live);await settle();assert.equal(lateStateWrites,0)
 console.log('PASS cached bike can start offline during refresh, double selection starts once and late response cannot update an unmounted screen')
 reset();render();await settle();unmount();fetches[0].resolve(live);await settle();assert.equal(lateStateWrites,0)
 console.log('PASS pending refresh does not set state after leaving Garage')
})().catch(e=>{console.error(e);process.exitCode=1})

