const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,f)
let slots=[],cursor=0,effects=[],calls=[],roadFail=false,selected=[],response,cleanups=[]
const original=Module._load
Module._load=function(n,p,m){
 if(n==='react')return {useState(v){const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},useRef(v){const i=cursor++;if(!(i in slots))slots[i]={current:v};return slots[i]},useMemo(fn){cursor++;return fn()},useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>old.deps[j]!==v)){old?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn();if(slots[i].cleanup)cleanups.push(slots[i].cleanup)})}}}
 if(n==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
 if(n==='react-native')return {Platform:{OS:'android'},StatusBar:{currentHeight:24},StyleSheet:{create:x=>x},BackHandler:{addEventListener(){return {remove(){}}}},Button:'Button',View:'View',Text:'Text',ScrollView:'ScrollView'}
 if(n==='react-native-webview')return {WebView:'WebView'}
 if(n.endsWith('/countyExploration'))return {async getRoadReferenceStatus(){if(roadFail)throw Error('Offline');return 'no_data'},getCountyMapPage(code,after){calls.push({code,after});return new Promise((resolve,reject)=>response={resolve,reject})}}
 if(n.endsWith('/countyMapHtml'))return {countyMapHtml(){return '<html></html>'}}
 return original.call(this,n,p,m)
}
const {CountyMapScreen}=require('../src/features/counties/CountyMapScreen.tsx')
const props={code:'047',name:'Nairobi',onClose(){},onSelectCounty(code,name){selected.push([code,name])},summary:{distanceKm:5,rideCount:2},summaryAsOf:'test time'}
function render(p=props){cursor=0;const tree=CountyMapScreen(p);for(const fn of effects.splice(0))fn();return tree}
const settle=()=>new Promise(r=>setImmediate(r))
function find(tree,predicate){if(!tree||typeof tree!=='object')return null;if(predicate(tree))return tree;for(const child of [tree.props?.children].flat(Infinity)){const f=find(child,predicate);if(f)return f}return null}
function text(tree){if(typeof tree==='string'||typeof tree==='number')return String(tree);if(!tree||typeof tree!=='object')return '';return [tree.props?.children].flat(Infinity).map(text).join(' ').replace(/\s+/g,' ')}
;(async()=>{
 render();await settle();let tree=render();assert.match(text(tree),/Loading/)
 response.resolve({boundary:{type:'Polygon'},paths:Array.from({length:25},(_,i)=>({id:'a'+i,segments:[],legacy:false})),neighbors:[{code:'022',name:'Kiambu',boundary:{}}],cursor:'a',more:true})
 await settle();tree=render();assert.equal(calls.at(-1).after,'a');response.resolve({boundary:null,paths:[{id:'b',segments:[],legacy:false}],neighbors:[],cursor:'b',more:false});await settle();tree=render();assert.match(text(tree),/26 ride contributions loaded/);assert.match(text(tree),/Cumulative riding distance/)
 assert(find(tree,t=>t.type==='WebView'));find(tree,t=>t.props?.title==='Kiambu').props.onPress();assert.deepEqual(selected,[['022','Kiambu']])
 const map=find(tree,t=>t.type==='WebView');map.props.onMessage({nativeEvent:{data:'{"type":"county_selected","code":"016"}'}});assert.equal(selected.length,1)
 assert.match(text(tree),/No additional rides/)
 roadFail=true;find(tree,t=>t.props?.title==='Refresh Map').props.onPress();await settle();response.reject(Error('UnknownHostException'));await settle();tree=render();assert(find(tree,t=>t.type==='WebView'));assert.match(text(tree),/Connection unavailable/);assert.match(text(tree),/26 ride contributions/);assert.match(text(tree),/could not be checked/)
 for(const cleanup of cleanups)cleanup()
 console.log('PASS county summary, loading/empty/pagination states, neighbor selection, forged message rejection, road-check failure isolation and map/path retention after failed refresh')
})().catch(e=>{console.error(e);process.exitCode=1})
