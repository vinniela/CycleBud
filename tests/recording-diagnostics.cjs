const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const {addDelivery,recordedGaps,recordingReport}=require('../src/domain/rides/recordingDiagnostics.ts')
let d
for(let i=0;i<100;i++)d=addDelivery(d,{receivedAt:100000+i,appState:'background',delivered:3,accepted:2,beforeSession:0,invalid:0,duplicateOrOlder:1,newestFixAt:100,newestFixDelayMs:i*1000})
assert.equal(d.recent.length,30);assert.equal(d.delivered,300);assert.equal(d.accepted,200);assert.equal(d.maxNewestFixDelayMs,99000)
const ride={id:'id',userId:'secret-account',bikeName:'secret-bike',lifecycle:'saved',points:[{latitude:1.23456,longitude:36.12345,timestamp:1000},{latitude:1.23456,longitude:36.12345,timestamp:65000},{latitude:1.23456,longitude:36.12345,timestamp:130000}],recordingBreaks:[{pointIndex:1,reason:'pause'}],metrics:{distanceKm:0},recordingDiagnostics:d}
const gaps=recordedGaps(ride);assert.equal(gaps.length,2);assert.equal(gaps[0].reason,'pause');assert.equal(gaps[1].reason,'unclassified')
const report=recordingReport(ride,null);for(const privateValue of ['secret-account','secret-bike','1.23456','36.12345'])assert(!report.includes(privateValue))
assert.equal(JSON.parse(report).diagnostics.recent.length,30)
assert.equal(recordedGaps({...ride,points:[]}).length,0)
console.log('PASS bounded callback history, durable counts, pause/gap distinction and report excludes route coordinates/account identity')

assert.equal(JSON.parse(report).appVersion,require('../app.json').expo.version)
assert(d.interruptions.length>0);assert(d.interruptions.length<=100)
const interruption=addDelivery(undefined,{receivedAt:1000,appState:'active',delivered:1,accepted:1,beforeSession:0,invalid:0,duplicateOrOlder:0,newestFixAt:1000,newestFixDelayMs:0})
const recovered=addDelivery(interruption,{receivedAt:121000,appState:'background',delivered:1,accepted:1,beforeSession:0,invalid:0,duplicateOrOlder:0,newestFixAt:121000,newestFixDelayMs:0})
assert.equal(recovered.interruptions.length,2)
console.log('PASS actual build version and bounded interruption evidence')

const {recordingCoverage}=require('../src/domain/rides/recordingDiagnostics.ts')
const timedRide={...ride,startedAt:new Date(100000).toISOString(),endedAt:new Date(260000).toISOString(),points:[130000,133000,150000,230000,233000].map(timestamp=>({timestamp})),recordingBreaks:[]}
const journal={controlEvents:[
 {kind:'interval_start',at:100000,acceptAfter:100000,source:'start'},
 {kind:'interval_end',at:160000,source:'manual_pause'},
 {kind:'interval_start',at:220000,acceptAfter:220000,source:'resume'},
 {kind:'interval_end',at:260000,source:'finish'}
]}
const coverage=recordingCoverage(timedRide,journal)
assert.equal(coverage.intervalEvidence,'timestamped_recording_controls')
assert.deepEqual(coverage.missingIntervals.map(x=>[x.position,x.seconds]),[['leading',30],['internal',17],['trailing',27]])
assert.equal(coverage.timeInMissingIntervalsSec,74)
assert.equal(recordingCoverage({...timedRide,points:[]},journal).timeInMissingIntervalsSec,100)
assert.equal(recordingCoverage(timedRide,null).intervalEvidence,'incomplete_pause_timing_do_not_treat_as_unpaused_loss')
assert.equal(JSON.parse(recordingReport(timedRide,null,journal)).reportVersion,3)
console.log('PASS leading/internal/trailing loss, empty recording intervals and explicit pause exclusion')
