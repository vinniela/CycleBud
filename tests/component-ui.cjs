const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const e of ['.ts','.tsx'])require.extensions[e]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
let slots=[],cursor=0,effects=[],back,alerts=[],closed=0,rows=[],saves=0,removes=0,fail=false
const uuid=n=>n.repeat(8)+'-'+n.repeat(4)+'-4'+n.repeat(3)+'-8'+n.repeat(3)+'-'+n.repeat(12);let seq=0
const hooks={useState(v){const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],x=>slots[i]=typeof x==='function'?x(slots[i]):x]},useRef(v){const i=cursor++;return slots[i]??(slots[i]={current:v})},useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();slots[i]={deps};effects.push(()=>slots[i].cleanup=fn())}}}
const draftDisk=new Map();
const original=Module._load
Module._load=function(n,p,m){
 if(n==='@react-native-async-storage/async-storage')return {getItem:async k=>draftDisk.get(k)??null,setItem:async(k,v)=>draftDisk.set(k,v)}

 if(n.endsWith('/localRideStore'))return {listLocalRides:async()=>[]};if(n==='react')return hooks;if(n==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
 if(n==='react-native')return {ScrollView:'ScrollView',View:'View',Text:'Text',TextInput:'TextInput',Pressable:'Pressable',StyleSheet:{create:x=>x},BackHandler:{addEventListener(_,fn){back=fn;return {remove(){}}}},Alert:{alert(title,message,buttons){alerts.push({title,message,buttons})}}}
 if(n.endsWith('/garage/components'))return {CATEGORIES:['chain','other'],cachedComponents:async()=>rows,fetchComponents:async()=>rows,saveComponent:async(_,d)=>{saves++;if(fail)throw Error('offline');rows=[d,...rows.filter(r=>r.id!==d.id)]},removeComponent:async(_,__,id)=>{removes++;rows=rows.map(r=>r.id===id?{...r,active:false,removedAt:'2026-10-27'}:r)}}
 if(n.endsWith('/rides/id'))return {createRideId:()=>uuid(String(++seq))};if(n.endsWith('/backgroundRideLocation'))return {recordingErrorMessage:e=>e.message};return original.call(this,n,p,m)
}
const {ComponentScreen}=require('../src/features/garage/ComponentScreen.tsx'),props={userId:'owner',bikeId:uuid('9'),bikeName:'Commuter',onClose(){closed++}}
function render(){cursor=0;const t=ComponentScreen(props);for(const f of effects.splice(0))f();return t}
function all(t){if(!t||typeof t!=='object')return [];return [t,...[t.props?.children].flat(Infinity).flatMap(all)]}
function button(t,title){const b=all(t).find(n=>n.props?.title===title);assert(b,title);return b.props.onPress}
function text(t){if(typeof t==='string'||typeof t==='number')return String(t);if(!t||typeof t!=='object')return '';return [t.props?.children].flat(Infinity).map(text).join(' ')}
const snapshot=(name,tree)=>{if(process.env.CYCLEBUD_UI_DIR)require('./garage-preview.cjs').save(name,tree)}
const settle=()=>new Promise(r=>setImmediate(r))
;(async()=>{let tree=render();await settle();tree=render();assert.match(text(tree),/No components recorded/);snapshot('component-empty',tree);button(tree,'Add Component')();tree=render();button(tree,'Rear')();tree=render();button(tree,'Left')();tree=render();button(tree,'✓ Left')();tree=render();button(tree,'Right')();tree=render();const brand=all(tree).find(n=>n.props?.accessibilityLabel==='Brand (optional)');brand.props.onChangeText('Shimano');tree=render();snapshot('component-edit',tree);fail=true;button(tree,'Save Component')();await settle();tree=render();assert.match(text(tree),/Save not confirmed/);assert(button(tree,'Save Component'));fail=false;button(tree,'Save Component')();await settle();tree=render();assert.equal(saves,2);assert.match(text(tree),/Shimano/);assert.match(text(tree),/rear · right/);assert.match(text(tree),/Component mileage: Unknown/);snapshot('component-current',tree);button(tree,'Remove Component')();assert.match(alerts.at(-1).title,/Remove/);alerts.at(-1).buttons[1].onPress();await settle();tree=render();assert.equal(removes,1);assert.match(text(tree),/Removed/);snapshot('component-removed',tree);button(tree,'Add Component')();tree=render();back();await settle();tree=render();assert.match(text(tree),/Continue your draft/);snapshot('component-draft-card',tree);button(tree,'Back to Bicycle')();assert.equal(closed,1);console.log('PASS component empty, add, failed retry, unknown usage, removal and Back flow')})().catch(e=>{console.error(e);process.exitCode=1})
