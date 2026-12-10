const assert=require('node:assert/strict'),h=require('./navigation-harness.cjs')
;(async()=>{
 h.render();await h.settle();h.render()
 h.screen().props.onWorkshop({id:'bike-1',name:'Flexi'},'record-2');let focused=h.render()
 assert.equal(focused.type,'MaintenanceScreen');assert.equal(focused.props.bikeId,'bike-1');assert.equal(focused.props.recordId,'record-2');assert.equal(focused.props.canEdit,false);focused.props.onClose();assert.equal(h.render().type,'HomeScreen')
 h.shell().props.onProfile();let profile=h.render();assert.equal(profile.type,'ProfileScreen')
 profile.props.onGarage();let garage=h.render();assert.equal(garage.props.closeLabel,'Back to Profile');garage.props.onClose();assert.equal(h.render().type,'ProfileScreen')
 h.screen().props.onHistory();let history=h.render();const ride={id:'saved',userId:'owner',lifecycle:'saved'}
 history.props.onOpenRide(ride);let detail=h.render();detail.props.onClose();history=h.render();assert.equal(history.type,'RideHistoryScreen');history.props.onClose();assert.equal(h.render().type,'ProfileScreen')
 h.shell().props.onSection('explore');h.render().props.onCounties();let county=h.render();assert.equal(county.props.closeLabel,'Back to Explore');county.props.onClose();assert.equal(h.render().type,'ExploreScreen')
 h.shell().props.onSection('community');assert.equal(h.render().type,'UpcomingScreen');assert.equal(h.render().props.area,'community')
 h.shell().props.onSection('market');assert.equal(h.render().props.area,'market')
 h.shell().props.onProfile();h.render().props.onSync();let sync=h.render();assert.equal(sync.type,'SyncQueueScreen');sync.props.onRide(ride);detail=h.render();assert.equal(detail.props.closeLabel,'Back to Sync')
 detail.props.onOpenSettings(ride);h.render().props.onClose();h.render().props.onClose();assert.equal(h.render().type,'SyncQueueScreen')
 h.screen().props.onClose();h.render();h.state.primary={id:'primary',name:'Daily'};h.state.reviewed=true
 h.shell().props.onRide();h.shell().props.onRide();await h.settle();let current=h.render();assert.equal(current.type,'RideScreen');assert.equal(current.props.initialRide.bikeId,'primary');assert.equal(current.props.autoStart,undefined);assert.equal(current.props.initialRide.lifecycle,'ready');assert.equal(h.state.created,1)
 current.props.onChooseBike(current.props.initialRide);garage=h.render();assert.equal(garage.type,'GarageScreen');garage.props.onRetired('primary');garage=h.render();garage.props.onClose();current=h.render();assert.equal(current.props.initialRide.bikeId,null);assert.equal(current.props.initialRide.lifecycle,'ready');assert.equal(h.state.created,1)
 current.props.onClose();h.render();h.state.storageError=true;h.shell().props.onRide();await h.settle();assert.equal(h.render().type,'HomeScreen');assert.equal(h.state.created,1)
 h.state.storageError=false;let release;h.state.readGate=new Promise(r=>release=r)
 h.shell().props.onRide();h.shell().props.onProfile();h.render();h.state.readGate=null;release();await h.settle()
 assert.equal(h.render().type,'ProfileScreen');assert.equal(h.state.created,1)
 console.log('PASS Profile hierarchy, history/map origins, unavailable areas, sync detail/settings return, primary central Ride, double-tap guard, storage failure and stale async entry protection')
})().catch(e=>{console.error(e);process.exitCode=1})

