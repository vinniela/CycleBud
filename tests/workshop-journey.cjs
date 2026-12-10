const assert=require('node:assert/strict'),h=require('./ui-harness.cjs'),Mod=require('node:module')
const {workshop}=require('../src/features/home/workshop'),bike=h.data.bike
const row=(id,status,dueOn,b=bike.id)=>({record:{id,status,dueOn,bikeId:b,title:id,updatedAt:'2026-11-18'}})
const rows=[row('done','completed','2020'),row('retired task','stopped','2019'),row('wrong bike','planned','2018','other'),row('undated','follow_up',''),row('Brake pads','planned','2026-11-16'),row('Chain','in_progress','2026-11-22')]
const snapshot=()=>workshop(rows,bike.id,'2026-11-18')
assert.equal(snapshot().id,'Brake pads');assert.match(snapshot().text,/Overdue/);assert.match(workshop([],bike.id,'2026').text,/No maintenance records/)
assert.match(workshop([rows[0]],bike.id,'2026').text,/No open tasks/)
let fail=false,opened
const original=Mod._load;Mod._load=function(n,...a){if(n.endsWith('/garage/maintenance'))return {listMaintenance:async(user,id)=>{assert.equal(user,'owner');assert.equal(id,bike.id);if(fail)throw Error();return rows}};return original.call(this,n,...a)}
const {HomeScreen}=require('../src/features/home/HomeScreen')
const props={session:{user:{id:'owner'}},onWorkshop:(b,id)=>opened=[b.id,id],onOpenGarage:()=>opened='garage'}
async function run(){h.reset();h.render(HomeScreen,props);await h.settle();return h.render(HomeScreen,props)}
;(async()=>{let tree=await run();h.action('Open maintenance: '+snapshot().text).props.onPress();assert.deepEqual(opened,[bike.id,'Brake pads'])
 fail=true;tree=await run();assert.doesNotMatch(h.text(tree),/Cycling updates/);assert.ok(h.action('Prepare Ride'));console.log('PASS Workshop priority, status boundaries, ownership, exact record selection and unavailable cache')})().catch(e=>{console.error(e);process.exitCode=1})
