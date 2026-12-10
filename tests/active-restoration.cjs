const assert=require('node:assert/strict'),h=require('./navigation-harness.cjs')
;(async()=>{
 h.state.recoverable={id:'existing',userId:'owner',lifecycle:'active',points:[{timestamp:1}]}
 h.render();await h.settle();h.render();await h.settle();let screen=h.render()
 assert.equal(screen.type,'RideScreen');assert.equal(screen.props.initialRide.id,'existing');assert.equal(screen.props.autoStart,undefined)
 screen.props.onClose();assert.equal(h.render().type,'HomeScreen');h.active();await h.settle();assert.equal(h.render().type,'HomeScreen')
 h.shell().props.onSection('explore');assert.equal(h.render().type,'ExploreScreen');h.active();await h.settle();assert.equal(h.render().type,'ExploreScreen')
 h.shell().props.onRide();await h.settle();screen=h.render();assert.equal(screen.type,'RideScreen');assert.equal(screen.props.initialRide.id,'existing');assert.equal(h.state.created,0)
 h.state.recoverable={...h.state.recoverable,lifecycle:'paused'};screen.props.onClose();h.render();h.shell().props.onRide();await h.settle();screen=h.render();assert.equal(screen.props.initialRide.lifecycle,'paused')
 h.state.recoverable={...h.state.recoverable,userId:'other'};screen.props.onClose();h.render();h.active();await h.settle();assert.equal(h.render().type,'HomeScreen')
 h.signOut();assert.equal(h.render().type,'AuthScreen')
 console.log('PASS cold restoration, foreground preserves deliberate browsing, Ride reopens same active/paused ID without autostart, foreign-account isolation and sign-out')
})().catch(e=>{console.error(e);process.exitCode=1})

