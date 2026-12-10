const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const {postRideAnalysis}=require('../src/domain/rides/postRideAnalysis.ts'),{elevationAnalysis}=require('../src/domain/rides/elevation.ts')
const start=100000,p=i=>({timestamp:start+i*3000,latitude:-1,longitude:36,accuracyM:5,speedMps:3,altitudeM:1500,altitudeAccuracyM:3})
const ride={points:Array.from({length:30},(_,i)=>p(i)),startedAt:new Date(start).toISOString(),endedAt:new Date(start+1000000).toISOString(),metrics:{durationSec:1000,pausedTimeSec:0,distanceKm:1},recordingBreaks:[]}
assert.equal(postRideAnalysis(ride).segments.length,1);assert.equal(elevationAnalysis(ride).segments.length,1)
for(const reason of ['pause','restart']){
 const r={...ride,recordingBreaks:[{pointIndex:15,reason}]}
 assert(postRideAnalysis(r).breaks.some(b=>b.reason===reason));assert(elevationAnalysis(r).breaks.some(b=>b.reason===reason))
 assert.equal(postRideAnalysis(r).segments.length,2);assert.equal(elevationAnalysis(r).segments.length,2)
}
const bad={...ride,points:ride.points.map((x,i)=>i===15?{...x,accuracyM:171}:x)}
assert.equal(postRideAnalysis(bad).breaks[0].reason,'horizontal_accuracy');assert(elevationAnalysis(bad).breaks.some(b=>b.reason==='horizontal_accuracy'))
assert.equal(postRideAnalysis(bad).segments[1][0].seconds,48)
const reversed={...ride,points:[...ride.points.slice(0,15),p(3),...ride.points.slice(15)]}
const a=elevationAnalysis(reversed);assert(a.breaks.some(b=>b.reason==='invalid_or_out_of_order_timestamp'))
assert.equal(a.used,30);assert.equal(a.segments[1][0].seconds,45)
const gap={...ride,points:ride.points.map((x,i)=>({...x,timestamp:x.timestamp+(i>=15?18000:0)}))}
assert(postRideAnalysis(gap).breaks.some(b=>b.reason==='gap_over_15s'));assert(elevationAnalysis(gap).breaks.some(b=>b.reason==='gap_over_15s'))
assert.equal(postRideAnalysis({...ride,points:[...ride.points.slice(0,10),...ride.points.slice(10)]}).segments.length,1)
console.log('PASS continuous/batched data, pause/restart reasons, inaccurate exclusions, timestamp alignment, out-of-order altitude rejection and real gaps')
