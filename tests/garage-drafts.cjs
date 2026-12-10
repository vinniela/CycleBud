const fs=require('fs'),ts=require('typescript'),Module=require('module'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
const disk=new Map();let fail=false;const orig=Module._load;
Module._load=function(n,p,m){if(n==='@react-native-async-storage/async-storage')return {getItem:async k=>disk.get(k)??null,setItem:async(k,v)=>{if(fail)throw Error('storage full');disk.set(k,v)}};return orig.call(this,n,p,m)};
const file=require.resolve('../src/services/garage/drafts.ts');let api=require(file);
const bike={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'',type:'road',brand:'',model:''};
(async()=>{
 const first=await api.persistGarageDraft('alice','bicycles',bike);assert.equal((await api.listGarageDrafts('bob','bicycles')).length,0);
 delete require.cache[file];api=require(file);assert.deepEqual((await api.listGarageDrafts('alice','bicycles'))[0].value,bike);
 const newer={...bike,name:'Changed'};await api.persistGarageDraft('alice','bicycles',newer);assert.equal(await api.clearGarageDraft('alice','bicycles',bike.id,first.revision),false);assert.equal((await api.listGarageDrafts('alice','bicycles'))[0].value.name,'Changed');
 fail=true;await assert.rejects(api.persistGarageDraft('alice','bicycles',{...bike,name:'Lost'}));fail=false;assert.equal((await api.listGarageDrafts('alice','bicycles'))[0].value.name,'Changed');
 await api.persistGarageDraft('alice','bicycles',{...bike,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'});assert.equal((await api.listGarageDrafts('alice','bicycles')).length,2);
 assert.equal(await api.clearGarageDraft('alice','bicycles',bike.id,JSON.stringify(newer)),true);assert.equal((await api.listGarageDrafts('alice','bicycles')).length,1);
 const component={id:bike.id,itemId:bike.id,bikeId:bike.id,category:'chain',brand:'',model:'',cost:'',notes:'',observation:'',installedOn:'',active:true,removedAt:null};
 await api.persistGarageDraft('alice','components/'+bike.id,component);assert.equal((await api.listGarageDrafts('alice','components/other')).length,0);await assert.rejects(api.persistGarageDraft('alice','components/other',component));
 const k='@cyclebud/garage/drafts/v1/alice/bicycles';disk.set(k,'broken');await assert.rejects(api.listGarageDrafts('alice','bicycles'));await assert.rejects(api.persistGarageDraft('alice','bicycles',bike));assert.equal(disk.get(k),'broken');
 console.log('PASS restart recovery, account/bicycle isolation, multiple drafts, incomplete forms, failed-write preservation, revision-safe clearing and corrupt-data protection');
})().catch(e=>{console.error(e);process.exitCode=1});
