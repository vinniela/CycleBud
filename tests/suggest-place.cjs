const assert=require('node:assert/strict'),h=require('./ui-harness.cjs'),Mod=require('node:module')
const cache=new Map(),received=new Map();let offline=false,lost=false,disk=false,calls=0,last
const id='e217fc0f-be9b-4b7a-aef1-5411ca442100',mod=Mod._load
Mod._load=function(n,...a){if(n.includes('async-storage'))return {__esModule:true,default:{getItem:async k=>cache.get(k)??null,setItem:async(k,v)=>{if(disk)throw Error();cache.set(k,v)}}}
 if(n.endsWith('/supabase/client'))return {supabase:{rpc:(name,args)=>({abortSignal:async()=>{calls++;assert.equal(name,'submit_destination_suggestion');last=args;if(offline)throw Error();received.set(JSON.stringify(args),id);if(lost)throw Error();return {data:id,error:null}}})}}
 return mod.call(this,n,...a)}
const {SuggestPlace}=require('../src/features/explore/SuggestPlace'),{readReceipt}=require('../src/features/explore/suggestions')
const place={name:'Refill',category:'Water refill',county:'Example',lat:-1,lng:36},props={place,owner:'a'}
const render=()=>h.render(SuggestPlace,props),click=s=>h.action(s).props.onPress()
;(async()=>{h.reset();render();await h.settle();render();click('Suggest this place for review');assert.match(h.text(render()),/Pin: -1\s*, 36/);assert.equal(calls,0)
 offline=true;click('Send for review');await h.settle();assert.match(h.text(render()),/not confirmed/);assert.equal(received.size,0)
 offline=false;lost=true;click('Send for review');await h.settle();assert.match(h.text(render()),/not confirmed/);assert.equal(await readReceipt('a',place),null)
 lost=false;const send=h.action('Send for review').props.onPress;send();send();await h.settle();assert.equal(calls,3);assert.equal(received.size,1);assert.match(h.text(render()),/Submission received/);assert.deepEqual(last,{p_owner:'a',p_name:'Refill',p_category:'Water refill',p_county:'Example',p_lat:-1,p_lng:36})
 assert.equal(await readReceipt('b',place),null);h.reset();render();await h.settle();assert.match(h.text(render()),/Submission received/)
 props.owner='b';disk=true;h.reset();render();await h.settle();render();click('Suggest this place for review');render();click('Send for review');await h.settle();assert.match(h.text(render()),/receipt could not be saved/);console.log('PASS explicit preview, offline refusal, lost acknowledgement, double tap, owner-isolated durable receipts and failed receipt cache')
})().catch(e=>{console.error(e);process.exitCode=1})
