const assert=require('node:assert/strict'),h=require('./ui-harness.cjs')
const {HomeScreen}=require('../src/features/home/HomeScreen.tsx'),{ProfileScreen}=require('../src/features/profile/ProfileScreen.tsx'),{SyncQueueScreen}=require('../src/features/sync/SyncQueueScreen.tsx'),{AppShell}=require('../src/features/navigation/AppShell.tsx')
const session={user:{id:'owner',email:'rider@example.invalid'}}
const home={session,onStartRide(b,p){h.data.chosen.push({b,p})},onRecoverRide(r){h.data.chosen.push(r)},onOpenHistory(){},onOpenGarage(){},onOpenSettings(){},onChangeBike(){h.data.closed++},onOpenCounties(){},onOpenSync(){h.data.closed++}}
;(async()=>{
 h.data.prefs.usePrimary=false;h.render(HomeScreen,home);await h.settle();let tree=h.render(HomeScreen,home)
 assert.match(h.text(tree),/Make today a ride/);assert.match(h.text(tree),/12.48/);assert.equal(h.action('Prepare Ride').props.disabled,false)
 h.action('Prepare Ride').props.onPress();assert.equal(h.data.chosen[0].b.id,h.data.bike.id);assert.equal(h.data.chosen[0].p,undefined)
 h.action('View saved rides').props.onPress();assert.equal(h.data.closed,1)
 assert(!h.action('Use primary bicycle'));h.action('Change bicycle').props.onPress();assert.equal(h.data.closed,2);assert.equal(h.data.prefs.usePrimary,false)
 h.reset();h.data.recoverable={...h.data.ride,lifecycle:'active'};h.render(HomeScreen,home);await h.settle();tree=h.render(HomeScreen,home)
 assert.equal(h.action('Prepare Ride'),undefined);(h.action('Check current ride')??h.action('Return to Ride')).props.onPress();assert.equal(h.data.chosen[0].id,h.data.ride.id)
 h.unmount();await h.settle()
 console.log('PASS Home primary flow, sync entry, per-ride change preserves preferences and existing ride replaces new-start action')
 h.reset();let props={session,onGarage(){h.data.closed++},onHistory(){},onSettings(){},onCounties(){},onSync(){}}
 h.render(ProfileScreen,props);h.action('Sign Out').props.onPress();await h.settle();assert.deepEqual(h.data.signOutOrder,['pause','signOut'])
 h.data.queue.busy=true;h.emitQueue();tree=h.render(ProfileScreen,props);assert.equal(h.action('Sign Out').props.disabled,true)
 console.log('PASS Profile pauses recording before sign-out and prevents account change during a running batch')
 h.reset();h.data.queue={...h.data.queue,total:3,attempted:2,synced:1,failed:1,remaining:1,busy:true,items:[{rideId:'failed',title:'Example failed ride',startedAt:h.data.ride.startedAt,status:'failed',error:'Geometry verification failed'}]}
 props={userId:'owner',onClose(){h.data.closed++},onRide(){}}
 h.render(SyncQueueScreen,props);await h.settle();tree=h.render(SyncQueueScreen,props)
 assert.match(h.text(tree),/Geometry verification failed/);assert.match(h.text(tree),/KEPT ON PHONE/)
 h.action('Stop After Current Ride').props.onPress();assert.equal(h.stopCalls,1)
 h.action('Back to Profile').props.onPress();assert.equal(h.data.closed,1);h.unmount();assert.equal(h.stopCalls,1)
 h.reset();h.data.storageError=true;h.render(SyncQueueScreen,props);await h.settle();tree=h.render(SyncQueueScreen,props);assert.match(h.text(tree),/Storage unavailable/)
 h.data.storageError=false;h.action('Refresh Saved Rides').props.onPress();h.render(SyncQueueScreen,props);await h.settle();h.render(SyncQueueScreen,props);assert.equal(h.action('Sync Saved Rides').props.disabled,false)
 console.log('PASS sync per-ride errors, progress, safe-stop request, browsing does not cancel and storage-read retry recovers')
 h.reset();const sections=[],shell=h.expand(AppShell({section:'explore',onSection:s=>sections.push(s),onRide(){sections.push('ride')},onProfile(){sections.push('profile')},children:null}))
 const tabs=h.all(shell).filter(t=>t.props?.accessibilityRole==='tab');assert.equal(tabs.length,5);assert(tabs.find(t=>t.props.accessibilityLabel==='Explore').props.accessibilityState.selected)
 tabs.find(t=>t.props.accessibilityLabel==='Ride').props.onPress();assert.equal(sections.at(-1),'ride')
 assert(tabs.find(t=>t.props.accessibilityLabel.startsWith('Community')).props.accessibilityLabel.includes('not yet available'))
 console.log('PASS five labelled tab targets, selected state, central Ride action and honest unavailable-area labels')
})().catch(e=>{console.error(e);process.exitCode=1})

