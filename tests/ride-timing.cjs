const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename)
const {calculateRideTiming, calculateRideMetrics} = require('../src/domain/rides/metrics.ts')
const iso = n => new Date(n*1000).toISOString()
const ride = {lifecycle:'active',startedAt:iso(100),endedAt:null,pauseStartedAt:null,accumulatedPausedSec:0,points:[],metrics:{elevationGainM:0}}
const before=JSON.stringify(ride)
assert.deepEqual(calculateRideTiming(ride,iso(110)),{durationSec:10,pausedTimeSec:0,movingTimeSec:10})
assert.equal(calculateRideTiming(ride,iso(111)).durationSec,11)
assert.equal(calculateRideTiming(ride,iso(500)).durationSec,400) // foreground return catches up
assert.equal(JSON.stringify(ride),before) // no storage/state mutation
const paused={...ride,lifecycle:'paused',pauseStartedAt:iso(120),accumulatedPausedSec:5}
assert.deepEqual(calculateRideTiming(paused,iso(140)),{durationSec:40,pausedTimeSec:25,movingTimeSec:15})
assert.deepEqual(calculateRideTiming(paused,iso(150)),{durationSec:50,pausedTimeSec:35,movingTimeSec:15})
const resumed={...ride,accumulatedPausedSec:35}
assert.deepEqual(calculateRideTiming(resumed,iso(160)),{durationSec:60,pausedTimeSec:35,movingTimeSec:25})
const ended={...resumed,endedAt:iso(170),lifecycle:'saved'}
assert.deepEqual(calculateRideTiming(ended,iso(900)),{durationSec:70,pausedTimeSec:35,movingTimeSec:35})
const metrics=calculateRideMetrics(ended,iso(900))
assert.equal(metrics.durationSec,70);assert.equal(metrics.pausedTimeSec,35);assert.equal(metrics.movingTimeSec,35)
assert.equal(calculateRideTiming({...ride,startedAt:null},iso(900)).durationSec,0)
console.log('PASS advancing without GPS, foreground catch-up, paused/unpaused split, resume, ended freeze and shared persisted timing')
