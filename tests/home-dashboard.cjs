const assert=require('node:assert/strict'),h=require('./ui-harness.cjs')
const {compareWeeks}=require('../src/features/home/fieldWeek'),{HomeScreen}=require('../src/features/home/HomeScreen')
const now=new Date(2026,11,8,12),stamp=(day,hour)=>new Date(2026,11,day,hour).toISOString()
function ride(id,d,start,end,km){return {...h.data.ride,id,title:id,startedAt:stamp(d,start),endedAt:stamp(d,end),updatedAt:stamp(8,12),metrics:{distanceKm:km}}}
const a=ride('current',8,7,9,12),b=ride('past',1,8,10,10),later=ride('after cutoff',1,10,13,20)
assert.equal(compareWeeks([a,a,b,later], 'owner',now),20)
assert.equal(compareWeeks([a], 'owner',now),null)
assert.equal(compareWeeks([a,{...b,endedAt:null}], 'owner',now),null)
;(async()=>{h.reset();h.data.bikeCacheError=true
 const rows=[a,b,later,ride('third',5,8,9,10),ride('second',6,8,9,10),ride('fourth',4,8,9,10)]
 h.data.previewRides=[...rows,{...a,id:'foreign',userId:'foreign'}]
 const props={session:{user:{id:'owner'}}}
 h.render(HomeScreen,props);await h.settle();h.render(HomeScreen,props)
 assert.equal(h.action('Prepare Ride').props.disabled,false)
 const ids=h.all(h.render(HomeScreen,props)).map(n=>n.props.accessibilityLabel).filter(s=>s?.startsWith('Open ride '))
 assert.deepEqual(ids,['Open ride current','Open ride second','Open ride third','Open ride fourth'])
 h.action('Bars').props.onPress();h.render(HomeScreen,props);assert.equal(h.action('Bars').props.accessibilityState.selected,true)
 h.unmount();console.log('PASS Home Garage failure isolation, four latest starts, owner filter, chart toggle, equal cutoff and unavailable comparison')
})().catch(e=>{console.error(e);process.exitCode=1})
