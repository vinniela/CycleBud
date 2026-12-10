const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const disk=new Map();let row=null,failRead=false,conflict=false,writes=0,failAck=false,failDisk=false
const storage={async getItem(k){return disk.get(k)??null},async setItem(k,v){if(failDisk)throw Error('Disk full');disk.set(k,v)},async removeItem(k){disk.delete(k)}}
const client={from(){let payload=null;const q={select(){return q},eq(){return q},abortSignal(){return q},upsert(v){payload=v;return q},async maybeSingle(){if(failRead)throw Error('Offline');return {data:row,error:null}},async single(){writes++;if(conflict)return {data:null,error:{code:'23505'}};row={display_name:payload.display_name,username:payload.username};if(failAck)throw Error('Reply lost');return {data:row,error:null}}};return q}}
const load=Module._load;Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return storage;if(n.endsWith('/supabase/client'))return {supabase:client};return load.call(this,n,p,m)}
const s=require('../src/services/profile/riderProfile.ts')
;(async()=>{
assert.deepEqual(s.validateProfile({displayName:' Rider ',username:'RIDEr_1'}),{displayName:'Rider',username:'rider_1'});assert.throws(()=>s.validateProfile({displayName:'',username:'a'}));assert.throws(()=>s.validateProfile({displayName:'A',username:'bad name'}))
await s.saveProfileDraft('a',{displayName:'Draft',username:'rider'});assert.equal(await s.readProfileDraft('b'),null)
failRead=true;await assert.rejects(s.saveRiderProfile('a',{displayName:'Rider',username:'rider'}),/Offline/);assert(await s.readProfileDraft('a'));failRead=false
conflict=true;await assert.rejects(s.saveRiderProfile('a',{displayName:'Rider',username:'rider'}),/already taken/);assert(await s.readProfileDraft('a'));conflict=false
failAck=true;await assert.rejects(s.saveRiderProfile('a',{displayName:'Rider',username:'rider'}),/Reply lost/);failAck=false;const count=writes;await s.saveRiderProfile('a',{displayName:'Rider',username:'rider'});assert.equal(writes,count);assert.equal(await s.readProfileDraft('a'),null)
failDisk=true;await assert.rejects(s.saveRiderProfile('a',{displayName:'New',username:'new_rider'}),/Disk full/);assert.equal(writes,count)
console.log('PASS profile normalization, owner-isolated drafts, offline preservation, username conflict, lost-ack retry reconciliation and storage failure')
})().catch(e=>{console.error(e);process.exitCode=1})
