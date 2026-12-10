const assert=require('node:assert/strict'),h=require('./navigation-harness.cjs')
;(async()=>{
 h.render();await h.settle();let home=h.render();assert.equal(home.type,'HomeScreen')
 const bike={id:'bike',name:'Primary'}
 h.state.reviewed=false
 home.props.onStartRide(bike);await h.settle();let ride=h.render()
 assert.equal(ride.type,'RideScreen');assert.equal(ride.props.initialRide.bikeId,'bike');assert.equal(ride.props.initialRide.lifecycle,'ready');assert.equal(ride.props.autoStart,undefined)
 const draft=ride.props.initialRide
 ride.props.onOpenSettings(draft);let settings=h.render();assert.equal(settings.type,'RecordingSettings')
 settings.props.onComplete();ride=h.render();assert.equal(ride.props.initialRide.id,draft.id);assert.equal(ride.props.autoStart,undefined)
 ride.props.onChooseBike(draft);let garage=h.render();assert.equal(garage.type,'GarageScreen');assert.equal(garage.props.closeLabel,'Back to Ready to Ride')
 garage.props.onClose();ride=h.render();assert.equal(ride.props.initialRide.id,draft.id);assert.equal(ride.props.initialRide.bikeId,'bike')
 ride.props.onChooseBike(draft);garage=h.render();garage.props.onChoose({id:'second',name:'Weekend'});garage.props.onChoose(null);await h.settle();ride=h.render()
 assert.equal(ride.props.initialRide.id,draft.id);assert.equal(ride.props.initialRide.bikeId,'second');assert.equal(ride.props.initialRide.lifecycle,'ready')
 ride.props.onChooseBike(ride.props.initialRide);h.render().props.onChoose(null);await h.settle();ride=h.render();assert.equal(ride.props.initialRide.bikeId,null)
 ride.props.onClose();home=h.render();home.props.onStartRide(null);await h.settle();ride=h.render()
 assert.equal(ride.type,'RideScreen');assert.equal(ride.props.initialRide.lifecycle,'ready');assert.equal(ride.props.initialRide.bikeId,undefined)
 ride.props.onClose();home=h.render();home.props.onOpenCounties();let counties=h.render();assert.equal(counties.type,'CountyAnalysisScreen');counties.props.onClose();assert.equal(h.render().type,'HomeScreen')
 // Another entry must open an existing unfinished ride instead of replacing it.
 h.state.recoverable={id:'existing',userId:'owner',lifecycle:'paused'};h.shell().props.onRide();await h.settle();ride=h.render();assert.equal(ride.props.initialRide.id,'existing')
 console.log('PASS intentional ready entry before setup, settings return, bicycle selection/cancel/no-bike, duplicate selection guard, Home county return and unfinished ride protection')
})().catch(e=>{console.error(e);process.exitCode=1})
