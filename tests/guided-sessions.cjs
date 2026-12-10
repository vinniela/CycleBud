const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const memory=new Map();let fail=false
const storage={getItem:async k=>memory.get(k)??null,setItem:async(k,v)=>{if(fail)throw Error('disk full');memory.set(k,v)}}
const original=Module._load;Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return {__esModule:true,default:storage};return original.call(this,n,p,m)}
let g=require('../src/services/garage/guidedSessions.ts');const {VISUAL_INSPECTION}=require('../src/domain/garage/procedures.ts')
const session={id:'session',bikeId:'bike',procedure:VISUAL_INSPECTION,checkedStepIds:['frame'],notes:'Look again',status:'paused',updatedAt:new Date().toISOString()}
;(async()=>{await g.saveGuidedDraft('user','bike',session);delete require.cache[require.resolve('../src/services/garage/guidedSessions.ts')];g=require('../src/services/garage/guidedSessions.ts');assert.deepEqual((await g.listGuidedDrafts('user','bike'))[0],session);assert.equal((await g.listGuidedDrafts('other','bike')).length,0)
await assert.rejects(g.saveGuidedDraft('user','bike',{...session,checkedStepIds:['missing']}),/Invalid/);fail=true;await assert.rejects(g.saveGuidedDraft('user','bike',{...session,status:'stopped'}),/disk full/);fail=false;assert.equal((await g.listGuidedDrafts('user','bike'))[0].status,'paused');console.log('PASS versioned guided drafts persist across restart, remain account-scoped and reject invalid progress or failed writes')})().catch(e=>{console.error(e);process.exitCode=1})
