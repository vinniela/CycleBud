const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const disk=new Map();let fail=false
const orig=Module._load;Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return {async getItem(k){return disk.get(k)??null},async setItem(k,v){if(fail)throw Error('disk full');disk.set(k,v)}};return orig.call(this,n,p,m)}
const {loadRiderPreferences:load,updateRiderPreferences:update}=require('../src/services/garage/riderPreferences.ts')
;(async()=>{
 assert.deepEqual(await load('a'),{primaryBikeId:null,usePrimary:true,setupReviewed:false})
 await Promise.all([update('a',{primaryBikeId:'bike-one'}),update('a',{setupReviewed:true})]);assert.equal((await load('a')).primaryBikeId,'bike-one');assert.equal((await load('a')).setupReviewed,true)
 await update('a',{usePrimary:false});assert.equal((await load('a')).usePrimary,false);assert.equal((await load('b')).primaryBikeId,null)
 disk.set('@cyclebud/preferences/v1/b','null');assert.equal((await load('b')).setupReviewed,false)
 fail=true;await assert.rejects(update('a',{primaryBikeId:'lost'}));fail=false;assert.equal((await load('a')).primaryBikeId,'bike-one');await update('a',{primaryBikeId:'bike-two'});assert.equal((await load('a')).primaryBikeId,'bike-two')
 console.log('PASS account isolation, first-use defaults, remembered toggle, serialized preference changes, corrupt data and failed-write recovery')
})().catch(e=>{console.error(e);process.exitCode=1})
