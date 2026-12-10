const assert=require('node:assert/strict'),h=require('./navigation-harness.cjs')
;(async()=>{
 h.render();await h.settle();let home=h.render();home.props.onOpenCounties();let list=h.render()
 const summaries=[{code:'047',name:'Nairobi',distanceKm:4,rideCount:2},{code:'022',name:'Kiambu',distanceKm:2,rideCount:1}]
 list.props.onOpenCounty('047','Nairobi',summaries,'loaded time');let map=h.render();assert.equal(map.type,'CountyMapScreen');assert.equal(map.props.summary.distanceKm,4)
 map.props.onSelectCounty('022','Kiambu');map=h.render();assert.equal(map.props.code,'022');assert.equal(map.props.summary.distanceKm,2);assert.equal(map.props.summaryAsOf,'loaded time')
 map.props.onClose();assert.equal(h.render().type,'CountyAnalysisScreen')
 console.log('PASS selected county summary, neighbor cached totals/as-of and return to county list')
})().catch(e=>{console.error(e);process.exitCode=1})

