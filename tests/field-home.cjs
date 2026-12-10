const assert=require('node:assert/strict'),h=require('./ui-harness.cjs'),{fieldWeek}=require('../src/features/home/fieldWeek.ts'),{HomeScreen}=require('../src/features/home/HomeScreen.tsx')
const props={session:{user:{id:'owner'}},onRecoverRide:r=>h.data.chosen.push(r.id),onStartRide:()=>{throw Error('Unexpected auto-start')}}
async function home(rows,rec){h.reset();h.data.previewRides=rows;h.data.recoverable=rec;h.render(HomeScreen,props);await h.settle();return h.render(HomeScreen,props)}
;(async()=>{
const now=new Date(2026,10,5,10),r={...h.data.ride,startedAt:new Date(2026,10,2,6).toISOString()}
const week=fieldWeek([r,r,{...r,id:'other',userId:'another'},{...r,id:'old',startedAt:new Date(2026,10,1).toISOString()}],'owner',now);assert.equal(week.count,1);assert.equal(week.km,12.48);assert.equal(week.days[0].n,1)
const active={...r,lifecycle:'active',createdAt:new Date(Date.now()-120000).toISOString(),startedAt:new Date(Date.now()-120000).toISOString(),updatedAt:new Date().toISOString(),points:[{timestamp:Date.now()-61000,accuracyM:5,latitude:0,longitude:0}]}
let tree=await home([active],active);assert.match(h.text(tree),/Recording needs attention/);assert.match(h.text(tree),/Internet offline/);assert.equal(h.action('Prepare Ride'),undefined);h.action('Check current ride').props.onPress();assert.equal(h.data.chosen[0],active.id)
tree=await home([{...r,title:'Specific local ride',updatedAt:r.createdAt}],null);h.action('Open ride Specific local ride').props.onPress();assert.equal(h.data.chosen[0],r.id)
const paused={...active,lifecycle:'paused'};tree=await home([paused],paused);assert.match(h.text(tree),/Ride paused/);assert(!h.text(tree).includes('Recording needs attention'));h.action('Return to paused ride').props.onPress();assert.equal(h.data.chosen[0],active.id)
for(const state of ['active','paused','review']){
 h.reset();h.data.bikeCacheError=true;h.data.previewRides=[{...active,lifecycle:state}];h.data.recoverable=h.data.previewRides[0];h.render(HomeScreen,props);await h.settle();tree=h.render(HomeScreen,props);
 assert(!h.action('Prepare Ride'));h.action(state==='paused'?'Return to paused ride':state==='review'?'Review interrupted ride':'Check current ride').props.onPress();assert.equal(h.data.chosen[0],active.id)
}
tree=await home([],null);assert.match(h.text(tree),/Your week starts here/);assert.match(h.text(tree),/Your saved rides will appear here/);assert.match(h.text(tree),/2.0 km · In progress/)
h.reset();h.data.storageError=true;h.render(HomeScreen,props);await h.settle();tree=h.render(HomeScreen,props);assert.match(h.text(tree),/Ride status unavailable/);assert.equal(h.action('Preparing your ride…').props.disabled,true)
h.unmount();console.log('PASS owner-specific weekly distance, de-duplication, Monday boundary, stale GPS independent from internet, same active/paused ID, first-ride empty and fail-closed restore')
})().catch(e=>{console.error(e);process.exit(1)})
