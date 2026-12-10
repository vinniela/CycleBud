const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,f);
const {startupGate}=require('../src/services/auth/startupGate.ts');const wait=ms=>new Promise(r=>setTimeout(r,ms));const hold=()=>new Promise(()=>{});
(async()=>{
 let shown=[],g=startupGate(hold,async()=>'owner',v=>shown.push(v),()=>{},()=>{},50);
 g.event(null,'INITIAL_SESSION');await wait(10);assert.deepEqual(shown,['owner']);g.event(null,'INITIAL_SESSION');await wait(10);assert(shown.every(v=>v==='owner'));g.event(null,'SIGNED_OUT');await wait(10);assert.equal(shown.at(-1),null);g.close();
 shown=[];let resolve;g=startupGate(hold,()=>new Promise(r=>resolve=r),v=>shown.push(v),()=>{},()=>{},1);await wait(10);g.event('other','SIGNED_IN');resolve('old');await wait(10);assert.deepEqual(shown,['other']);g.close();
 shown=[];g=startupGate(async()=>null,async()=>'cached',v=>shown.push(v),()=>{},()=>{},50);await wait(10);assert.deepEqual(shown,['cached']);g.close();
 shown=[];g=startupGate(async()=>null,async()=>null,v=>shown.push(v),()=>{},()=>{},50);await wait(10);assert.deepEqual(shown,[null]);g.close();
 shown=[];g=startupGate(hold,async()=>{throw Error('storage')},v=>shown.push(v),()=>{},()=>{},1);await wait(10);assert.deepEqual(shown,[]);g.close();
 shown=[];g=startupGate(hold,()=>new Promise(r=>resolve=r),v=>shown.push(v),()=>{},()=>{},1);await wait(10);g.close();resolve('old');await wait(10);assert.deepEqual(shown,[]);
 shown=[];g=startupGate(hold,()=>new Promise(r=>resolve=r),v=>shown.push(v),()=>{},()=>{},1);await wait(10);g.event(null,'INITIAL_SESSION');resolve(null);await wait(10);assert.deepEqual(shown,[null]);g.close();
 console.log('PASS null initialization, cached restoration, explicit signout, account switch, missing cache, storage failure and unmount races');
})().catch(e=>{console.error(e);process.exitCode=1});
