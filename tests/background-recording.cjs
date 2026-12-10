// Real recording/storage modules with in-memory Android and AsyncStorage fakes.
// These checks do not replace an installed-APK, screen-locked ride test.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const ts = require('typescript')
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8')
  module._compile(ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true
  }}).outputText, filename)
}
const disk = new Map()
let failRemove = false, failStop = false, failWrite = false, failStart = false, running = false, task, requestedOptions
const appState = { currentState: 'active' }
let foreground = 'granted', background = 'granted', precise = 'fine'
const storage = {
  async getItem(key) { return disk.get(key) ?? null },
  async setItem(key, value) {
    if (failWrite && key.startsWith('@cyclebud/rides/')) { failWrite = false; throw new Error('Disk full') }
    disk.set(key, value)
  },
  async removeItem(key) { if(failRemove && key.startsWith('@cyclebud/rides/')){failRemove=false;throw Error('Cleanup failed')} disk.delete(key) }
}
const location = {
  Accuracy: { BestForNavigation: 6, High:4 }, ActivityType: { Fitness: 3 },
  async hasStartedLocationUpdatesAsync() { return running },
  async stopLocationUpdatesAsync() { if(failStop)throw Error('Native stop failed');running = false },
  async startLocationUpdatesAsync(name, options) { requestedOptions = options; if (failStart) throw new Error('Native start failed'); running = true },
  async getForegroundPermissionsAsync() { return { status: foreground, android: { accuracy: precise } } },
  async requestForegroundPermissionsAsync() { return { status: foreground, android: { accuracy: precise } } },
  async getBackgroundPermissionsAsync() { return { status: background } },
  async requestBackgroundPermissionsAsync() { return { status: background } },
  async hasServicesEnabledAsync() { return true }
}
const originalLoad = Module._load
Module._load = function(name, parent, main) {
  if (name === 'expo-modules-core') return {requireOptionalNativeModule: () => ({})}
  if (name === 'expo-notifications') return require('./notification-mock.cjs')
  if (name === 'expo-file-system/legacy') return require('./diagnostic-file-mock.cjs')
  if (name === '@react-native-async-storage/async-storage') return storage
  if (name === 'expo-location') return location
  if (name === 'expo-network') return { async getNetworkStateAsync() { return { type: 'NONE', isConnected: false } } }
  if (name === 'expo-task-manager') return { defineTask(name, callback) { task = callback }, async isAvailableAsync() { return true } }
  if (name === 'react-native') return { Platform: { OS: 'android' }, AppState: appState, Alert: { alert(title, text, buttons) { buttons[1].onPress() } } }
  return originalLoad.call(this, name, parent, main)
}
const servicePath = require.resolve('../src/services/location/expoRideLocation.ts')
let service = require(servicePath)
const store = require('../src/services/rides/localRideStore.ts')
const { createLocalRide } = require('../src/domain/rides/factory.ts')
const point = timestamp => ({ timestamp, coords: { latitude: -1.2, longitude: 36.8 + timestamp % 100 / 100000, accuracy: 5, altitude: 1600, speed: 4 } })
let passed = 0
async function check(name, work) { await work(); passed++; console.log('PASS', name) }
async function main() {
  await check('denied or approximate location prevents recording', async () => {
    foreground = 'denied'; await assert.rejects(service.requestBackgroundRidePermission())
    foreground = 'granted'; precise = 'coarse'; await assert.rejects(service.requestBackgroundRidePermission())
    precise = 'fine'; background = 'denied'; await assert.rejects(service.requestBackgroundRidePermission())
    background = 'granted'; await service.requestBackgroundRidePermission()
    assert.equal(running, false)
  })
  const ride = createLocalRide({ userId: 'rider-one' })
  await check('start and native failure rollback, then successful retry', async () => {
    failStart = true
    await assert.rejects(service.startBackgroundRide(ride), /Native start failed/)
    assert.equal((await store.loadLocalRide(ride.id)).lifecycle, 'paused')
    failStart = false
    await service.startBackgroundRide(ride)
    assert.equal(running, true)
    assert.equal(requestedOptions.foregroundService.killServiceOnDestroy, false)
    assert.equal(requestedOptions.distanceInterval, 0)
    assert.equal(requestedOptions.timeInterval, 3000)
    assert.equal(requestedOptions.pausesUpdatesAutomatically, false)
    assert.equal(requestedOptions.deferredUpdatesInterval, 0)
  })
  let t = Date.now() + 100
  await check('sort batches, deduplicate timestamps and reject malformed points', async () => {
    const invalid = point(t + 3); invalid.coords.latitude = 100
    await task({ data: { locations: [point(t+2), point(t+1), point(t+1), invalid] } })
    assert.deepEqual((await store.loadLocalRide(ride.id)).points.map(p => p.timestamp), [t+1,t+2])
  })
  await check('stale screen seed cannot overwrite points on pause; late callbacks ignored', async () => {
    await service.pauseBackgroundRide(ride)
    await task({ data: { locations: [point(t+4)] } })
    const saved = await store.loadLocalRide(ride.id)
    assert.equal(saved.points.length, 2); assert.equal(saved.lifecycle, 'paused'); assert.equal(running, false)
    assert(saved.recordingBreaks.some(b => b.pointIndex === 2 && b.reason === 'pause'))
    assert.equal(saved.recordingBreaksComplete, true)
  })
  await check('only one unfinished ride may start', async () => {
    await assert.rejects(service.startBackgroundRide(createLocalRide({ userId: 'rider-one' })), /existing/)
  })
  await check('resume discards cached points from before the new recording interval', async () => {
    await service.startBackgroundRide(ride)
    const active = JSON.parse(disk.get('@cyclebud/recording/active/v1'))
    await task({ data: { locations: [point(active.acceptAfter - 1), point(t+5)] } })
    assert.equal((await store.loadLocalRide(ride.id)).points.length, 3)
  })
  await check('background callbacks save while another app is active', async () => {
    const before = (await store.loadLocalRide(ride.id)).points.length
    appState.currentState = 'background'
    await task({ data: { locations: [point(t + 5.5)] } })
    assert.equal(running, true)
    assert.equal((await store.loadLocalRide(ride.id)).points.length, before + 1)
    appState.currentState = 'active'
  })
  await check('storage error is visible and later GPS batches still save', async () => {
    failWrite = true
    await task({ data: { locations: [point(t+6)] } })
    assert.match((await service.readBackgroundRide(ride)).error, /Disk full/)
    delete require.cache[servicePath]; service=require(servicePath)
    await task({ data: { locations: [point(t+7)] } })
    const saved=await store.loadLocalRide(ride.id); assert.equal(saved.points.filter(p=>p.timestamp===t+6).length,1); assert.equal(saved.points.at(-1).sequence,saved.points.length)
    assert.equal((await store.loadLocalRide(ride.id)).points.at(-1).timestamp, t+7)
  })
  await check('background task rehydrates after JavaScript module restart', async () => {
    delete require.cache[servicePath]; service = require(servicePath)
    await task({ data: { locations: [point(t+8)] } })
    assert.equal((await store.loadLocalRide(ride.id)).points.at(-1).timestamp, t+8)
    assert((await store.loadLocalRide(ride.id)).recordingDiagnostics.delivered > 0)
  })
  await check('checking an already registered recorder preserves its interval and subscription', async () => {
    const before = await store.loadLocalRide(ride.id)
    await service.startBackgroundRide(before)
    const after = await store.loadLocalRide(ride.id)
    assert.deepEqual(after.recordingBreaks,before.recordingBreaks)
    assert.equal(running,true)
    assert.deepEqual(after.points, before.points)
    // Later simulated fixes must follow the new session cutoff, even on a slow host.
    t = Math.max(t, JSON.parse(disk.get('@cyclebud/recording/active/v1')).acceptAfter)
  })
  await check('simultaneous GPS and end preserve points already queued; stop rejects later points', async () => {
    const gps = task({ data: { locations: [point(t+9)] } })
    const end = service.endBackgroundRide(ride)
    await Promise.all([gps,end])
    await task({ data: { locations: [point(t+10)] } })
    let saved = await store.loadLocalRide(ride.id)
    assert.equal(saved.lifecycle, 'review'); assert.equal(saved.points.at(-1).timestamp,t+9)
    assert.equal(running,false)
    await service.saveBackgroundRide(ride)
    saved = await store.loadLocalRide(ride.id)
    assert.equal(saved.lifecycle,'saved'); assert.equal(saved.syncState,'pending')
  })
  await check('concurrent saves keep both index entries', async () => {
    const a=createLocalRide({userId:'rider-one'}), b=createLocalRide({userId:'rider-one'})
    await Promise.all([store.saveLocalRide(a),store.saveLocalRide(b)])
    const ids=(await store.listLocalRides()).map(r=>r.id)
    assert(ids.includes(a.id)); assert(ids.includes(b.id))
  })
  await check('sign out pauses and stops recording without deleting a ride', async () => {
    const next=createLocalRide({userId:'rider-one'})
    await service.startBackgroundRide(next)
    await service.stopRecordingForSignOut()
    assert.equal(running,false); assert.equal((await store.loadLocalRide(next.id)).lifecycle,'paused')
  })
  await check('stationary and slow background fixes survive batches and diagnostics explain rejects', async () => {
    // Finish the paused ride from the previous check before starting another.
    const paused = await store.findRecoverableRide('rider-one')
    await service.endBackgroundRide(paused); await service.saveBackgroundRide(paused)
    const slow = createLocalRide({ userId: 'rider-one' })
    await service.startBackgroundRide(slow)
    const start = JSON.parse(disk.get('@cyclebud/recording/active/v1')).acceptAfter
    const fixes = Array.from({ length: 50 }, (_, i) => ({ timestamp: start + i*3000, coords: { latitude: -1.2, longitude: 36.8, accuracy: 5, altitude: 1600, speed: 0 } }))
    await task({ data: { locations: fixes.slice().reverse() } })
    let saved = await store.loadLocalRide(slow.id)
    assert.equal(saved.points.length, 50); assert.equal(saved.metrics.distanceKm, 0)
    assert.equal(saved.lifecycle, 'active'); assert.equal(saved.recordingDiagnostics.accepted, 50)
    await task({ data: { locations: [fixes[0], {...fixes[0], timestamp: start-1}, {...fixes[0],timestamp:NaN}] } })
    saved = await store.loadLocalRide(slow.id)
    assert.equal(saved.points.length,50)
    assert.equal(saved.recordingDiagnostics.duplicateOrOlder,1)
    assert.equal(saved.recordingDiagnostics.beforeSession,1)
    assert.equal(saved.recordingDiagnostics.invalid,1)
    const last = fixes.at(-1).timestamp
    await task({ data: { locations: Array.from({length: 5}, (_, i) => ({ timestamp: last+(i+1)*3000, coords: { latitude: -1.2, longitude: 36.8+(i+1)*0.000001, accuracy: 5, speed: 0.05 } })) } })
    saved = await store.loadLocalRide(slow.id)
    assert.equal(saved.points.length,55)
    assert(saved.metrics.distanceKm > 0);assert(saved.metrics.distanceKm < 0.001)
    await service.endBackgroundRide(slow); await service.saveBackgroundRide(slow)
  })
  await check('discard serializes GPS, stops native service and cannot be resurrected', async () => {
    const seed=createLocalRide({userId:'rider-one'})
    await service.startBackgroundRide(seed)
    const gps=task({data:{locations:[point(Date.now()+100)]}})
    await Promise.all([gps,service.discardBackgroundRide(seed)])
    assert.equal(running,false)
    assert.equal(disk.has('@cyclebud/recording/active/v1'),false)
    assert.equal(await store.loadLocalRide(seed.id),null)
    await task({data:{locations:[point(Date.now()+200)]}})
    await assert.rejects(service.startBackgroundRide(seed),/discarded/)
    await assert.rejects(store.saveLocalRide(seed),/discarded/)
    assert.equal((await store.listLocalRides()).some(r=>r.id===seed.id),false)
    assert.equal((await store.listSyncCandidates()).some(r=>r.id===seed.id),false)
    delete require.cache[servicePath];service=require(servicePath)
    await assert.rejects(service.startBackgroundRide(seed),/discarded/)
  })
  await check('discard rejects saved and foreign-owned rides; supports review and paused rides', async () => {
    await assert.rejects(service.discardBackgroundRide(ride),/Saved or synchronized/)
    for(const state of ['paused','review']) {
      const seed=createLocalRide({userId:'rider-one'})
      await service.startBackgroundRide(seed)
      await assert.rejects(service.discardBackgroundRide({...seed,userId:'other'}),/another account/)
      if(state==='paused')await service.pauseBackgroundRide(seed)
      else await service.endBackgroundRide(seed)
      await service.discardBackgroundRide(seed)
      assert.equal(await store.loadLocalRide(seed.id),null)
    }
  })
  await check('native stop failure retains a recoverable paused ride; retry completes discard', async () => {
    const seed=createLocalRide({userId:'rider-one'})
    await service.startBackgroundRide(seed);failStop=true
    await assert.rejects(service.discardBackgroundRide(seed),/Native stop failed/)
    assert.equal((await store.loadLocalRide(seed.id)).lifecycle,'paused')
    await task({data:{locations:[point(Date.now()+300)]}})
    assert.equal((await store.loadLocalRide(seed.id)).points.length,0)
    failStop=false;await service.discardBackgroundRide(seed)
    assert.equal(await store.loadLocalRide(seed.id),null)
  })
  await check('discard marker failure preserves recovery and cleanup failure cannot reveal tombstoned ride', async () => {
    const seed=createLocalRide({userId:'rider-one'})
    await service.startBackgroundRide(seed);await service.pauseBackgroundRide(seed)
    failWrite=true
    await assert.rejects(service.discardBackgroundRide(seed),/Disk full/)
    assert.equal((await store.loadLocalRide(seed.id)).lifecycle,'paused')
    failRemove=true;await service.discardBackgroundRide(seed)
    assert.equal(await store.loadLocalRide(seed.id),null)
    assert.equal((await store.listLocalRides()).some(r=>r.id===seed.id),false)
    await assert.rejects(store.saveLocalRide(seed),/discarded/)
  })
  await check('foreground recovery repairs lost registration once, preserves points and never restarts a healthy registration', async () => {
    const seed=createLocalRide({userId:'rider-one'});await service.startBackgroundRide(seed)
    let marker=JSON.parse(disk.get('@cyclebud/recording/active/v1'))
    await task({data:{locations:[point(marker.acceptAfter+1)]}})
    const before=await store.loadLocalRide(seed.id)
    const healthy=await service.reconcileBackgroundRide(before)
    assert.equal(healthy.recordingBreaks.length,before.recordingBreaks.length)
    running=false
    const recovered=await service.reconcileBackgroundRide(before)
    assert.equal(running,true);assert.equal(recovered.id,seed.id);assert.deepEqual(recovered.points,before.points)
    assert.equal(recovered.recordingBreaks.at(-1).reason,'restart')
    const firstMarker=disk.get('@cyclebud/recording/active/v1')
    running=false;await service.reconcileBackgroundRide(recovered)
    assert.equal(running,false);assert.equal(disk.get('@cyclebud/recording/active/v1'),firstMarker)
    await service.startBackgroundRide(recovered);assert.equal(running,true)
    marker=JSON.parse(disk.get('@cyclebud/recording/active/v1'))
    await task({data:{locations:[point(Math.max(marker.acceptAfter+1,before.points.at(-1).timestamp+1))]}})
    await service.pauseBackgroundRide(seed);await service.reconcileBackgroundRide(await store.loadLocalRide(seed.id))
    assert.equal(running,false)
    await service.endBackgroundRide(seed);await service.saveBackgroundRide(seed)
  })
  await check('paused monitoring isolates every point, sends one alert, restores once and stops on resume/end/disable', async () => {
    const {saveReminderConfig}=require('../src/services/reminders/reminderPreferences.ts')
    const monitor=require('../src/services/reminders/pausedMonitor.ts'),notifications=require('./notification-mock.cjs')
    await saveReminderConfig('rider-one',{enabled:true,interval:120000,method:'both'})
    const seed=createLocalRide({userId:'rider-one'});await service.startBackgroundRide(seed)
    await service.pauseBackgroundRide(seed);assert.equal(running,true);assert.equal(requestedOptions.timeInterval,10000)
    const before=await store.loadLocalRide(seed.id),marker=await monitor.readPausedMonitor()
    const realNow=Date.now;let fake=marker.acceptAfter
    try {
      Date.now=()=>fake
      for(let i=0;i<7;i++){
        fake=marker.acceptAfter+i*10000
        await task({data:{locations:[{timestamp:fake,coords:{latitude:0,longitude:i*30/111195,accuracy:5,speed:3}}]}})
      }
      const after=await store.loadLocalRide(seed.id)
      assert.deepEqual(after,before);assert.equal(notifications.presented.size,1)
      assert.equal(disk.has('@cyclebud/recording/active/v1'),false)
      const stored=JSON.parse(disk.get('@cyclebud/recording/paused-monitor/v1'));assert(!JSON.stringify(stored).includes('latitude'));assert(stored.alertedOnce)
      await service.reconcilePausedReminder(after);assert.equal(running,true)
      await service.startBackgroundRide(after);assert.equal(await monitor.readPausedMonitor(),null);assert.equal(notifications.presented.size,0)
      await task({data:{locations:[{timestamp:marker.acceptAfter,coords:{latitude:0,longitude:0,accuracy:5,speed:3}}]}})
      assert.equal((await store.loadLocalRide(seed.id)).points.length,0)
      await service.pauseBackgroundRide(seed)
      await saveReminderConfig('rider-one',{enabled:false,interval:120000,method:'both'})
      await service.reconcilePausedReminder(await store.loadLocalRide(seed.id));assert.equal(running,false);assert.equal(await monitor.readPausedMonitor(),null)
      await service.endBackgroundRide(seed);await service.saveBackgroundRide(seed)
    }finally{Date.now=realNow}
  })
  await check('failed pause-monitor registration is surfaced without ending or mutating the paused ride',async()=>{
    const {saveReminderConfig}=require('../src/services/reminders/reminderPreferences.ts')
    await saveReminderConfig('rider-one',{enabled:true,interval:'once',method:'notification'})
    const seed=createLocalRide({userId:'rider-one'});await service.startBackgroundRide(seed);failStart=true
    await service.pauseBackgroundRide(seed)
    const status=await service.readBackgroundRide(seed)
    assert.equal(status.ride.lifecycle,'paused');assert.equal(status.monitoring.phase,'unavailable');assert.equal(status.monitoring.registered,false)
    failStart=false;await service.reconcilePausedReminder(status.ride);assert.equal(running,true)
    await service.endBackgroundRide(seed);assert.equal(running,false);await service.saveBackgroundRide(seed)
    await saveReminderConfig('rider-one',{enabled:false,interval:120000,method:'both'})
  })
  console.log(`${passed} recording checks passed`)
}
main().catch(error => { console.error(error); process.exitCode=1 })
