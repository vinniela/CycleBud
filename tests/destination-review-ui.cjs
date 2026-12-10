const assert=require('node:assert/strict'),h=require('./ui-harness.cjs'),Mod=require('node:module')
let reviewer=false,offline=false,lost=false,decisions=[]
const row={id:'pin',place_name:'Example refill',county:'Example',category:'Water refill',lat:-1,lng:36,outcome:'pending'}
const match={...row,id:'canonical',place_name:'Existing refill'}
const original=Mod._load
Mod._load=function(n,...a){if(n==='./reviewApi')return {
 page:async(_,mode)=>{if(offline)throw Error('Offline');return {reviewer,rows:mode==='targets'?[match]:mode==='mine'?[row,{...row,id:'m',outcome:'merged',matched_name:'Existing refill'},{...row,id:'d',outcome:'declined',reason:'Access private'},{...row,id:'a',outcome:'approved'}]:[row]}},
 decide:async(...args)=>{decisions.push(args);if(lost)throw Error('Decision not confirmed. Refresh the inbox before retrying.')}
 };return original.call(this,n,...a)}
const {DestinationReviews,ReviewForm}=require('../src/features/explore/DestinationReviews')
const center=()=>h.render(DestinationReviews,{owner:'r',onClose(){}}),click=s=>{const b=h.action(s);assert(b,s);b.props.onPress()}
let done=[]
const form=()=>h.render(ReviewForm,{owner:'r',r:row,onDone:v=>done.push(v),onCancel(){}})
;(async()=>{h.reset();center();await h.settle();let tree=center();assert(!h.action('Open reviewer inbox'));for(const s of ['Pending review','Approved for the catalog','Merged with: Existing refill','Declined · Access private'])assert(h.text(tree).includes(s))
 offline=true;click('Refresh status');center();await h.settle();tree=center();assert.match(h.text(tree),/Status unavailable/);assert(!h.text(tree).includes('Access private'))
 offline=false;reviewer=true;click('Refresh status');center();await h.settle();center();click('Open reviewer inbox');center();await h.settle();center();assert(h.action('Review Example refill'))
 h.reset();form();click('Decline suggestion');tree=form();assert(h.action('Confirm decline').props.disabled);h.all(tree).find(n=>n.props.accessibilityLabel==='Reason visible to rider').props.onChangeText('Access private');form()
 lost=true;click('Confirm decline');await h.settle();assert.match(h.text(form()),/not confirmed/);assert.deepEqual(done,[])
 lost=false;const submit=h.action('Confirm decline').props.onPress;submit();submit();await h.settle();assert.deepEqual(done,['declined']);assert.deepEqual(decisions.at(-1),['r','pin','declined',undefined,'Access private'])
 h.reset();form();click('Merge duplicate');form();await h.settle();form();assert(h.action('Confirm merge').props.disabled);click('Select Existing refill');form();click('Confirm merge');await h.settle();assert.deepEqual(decisions.at(-1),['r','pin','merged','canonical',undefined])
 h.reset();form();click('Approve place');form();click('Confirm approval');await h.settle();assert.deepEqual(done,['declined','merged','approved']);console.log('PASS rider statuses, reviewer access, stale offline data removed, explicit approval, required decline reason, double-tap guard and approved-target merge')
})().catch(e=>{console.error(e);process.exitCode=1})
