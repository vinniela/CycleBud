const fs=require('fs'),ts=require('typescript'),Module=require('module'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
let slots=[],cursor=0,effects=[],disk=new Map(),fail=false,late=0,mounted=true;
const hooks={useState(v){const i=cursor++;if(!(i in slots))slots[i]=v;return[slots[i],v=>{if(!mounted)late++;slots[i]=typeof v==='function'?v(slots[i]):v}]},useRef(v){const i=cursor++;return slots[i]??(slots[i]={current:v})},useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();slots[i]={deps};effects.push(()=>slots[i].cleanup=fn())}}};
const orig=Module._load;Module._load=function(n,p,m){if(n==='react')return hooks;if(n==='@react-native-async-storage/async-storage')return{getItem:async k=>disk.get(k)??null,setItem:async(k,v)=>{if(fail)throw Error('disk');disk.set(k,v)}};return orig.call(this,n,p,m)};
const {useGarageDrafts}=require('../src/features/garage/useGarageDrafts.ts');
const wait=()=>new Promise(r=>setImmediate(r));
function render(owner='alice'){cursor=0;const v=useGarageDrafts(owner,'bicycles');for(const f of effects.splice(0))f();return v}
function unmount(){for(const s of slots)s?.cleanup?.();mounted=false}
function mount(){slots=[];effects=[];mounted=true}
const draft={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Bike',type:'road',brand:'',model:''};
(async()=>{
 let v=render();await wait();v=render();assert(v.ready);v.setDraft(draft);v=render();await wait();v=render();assert.match(v.status,/Draft saved on this phone/);
 unmount();await wait();assert.equal(late,0);mount();v=render();await wait();v=render();assert.equal(v.draft,null);assert.equal(v.rows[0].value.name,'Bike');
 v.setDraft(v.rows[0].value);v=render();await wait();v=render();fail=true;await assert.rejects(v.keep());v=render();assert.equal(v.draft.name,'Bike');fail=false;await v.keep();v=render();assert.equal(v.draft,null);
 unmount();mount();v=render('bob');await wait();v=render('bob');assert.equal(v.rows.length,0);
 unmount();mount();v=render();await wait();v=render();await v.discard(v.rows[0]);v=render();assert.equal(v.rows.length,0);
 console.log('PASS hook restores a prompt instead of opening editor, confirms local writes, blocks Back after write failure, keeps on Back, isolates accounts, discards and ignores unmount results');
})().catch(e=>{console.error(e);process.exitCode=1});
