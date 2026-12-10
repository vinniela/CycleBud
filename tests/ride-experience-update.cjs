const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
let nativeFail=false,journalFail=false
const load=Module._load
Module._load=function(n,p,m){if(n.endsWith('/backgroundRideLocation'))return {nativeRecordingReport:async()=>{if(nativeFail)throw Error('Native unavailable');return {events:[{kind:'user_marker',detail:'camera_test_start',at:at+5000},{at:at+18000,kind:'screen_locked'},{at:at+20000,kind:'batch_committed',detail:'private-raw'}],truncated:false}}};if(n.endsWith('/rideDiagnosticJournal'))return {readDiagnosticJournal:async()=>{if(journalFail)throw Error('Journal unavailable');return null}};return load.call(this,n,p,m)}
const {createLocalRide}=require('../src/domain/rides/factory.ts'),{exportRecordingReport}=require('../src/services/rides/exportRecordingReport.ts'),{rideRecap,recapHtml}=require('../src/domain/rides/rideRecap.ts')
const at=Date.now()-100000,ride={...createLocalRide({userId:'private-owner',bikeId:'private-bike'}),recordingEngine:'kotlin_v1',lifecycle:'saved',startedAt:new Date(at).toISOString(),endedAt:new Date(at+90000).toISOString(),kotlinControls:[{action:'start',at},{action:'end',at:at+90000}],metrics:{distanceKm:2,durationSec:90,pausedTimeSec:0},points:Array.from({length:31},(_,i)=>({latitude:0,longitude:i*.001,timestamp:at+i*3000,speedMps:5,accuracyM:5,altitudeM:100+i,altitudeAccuracyM:3})),recordingBreaks:[{pointIndex:15,reason:'pause'}]}
;(async()=>{
const report=JSON.parse(await exportRecordingReport(ride,null));assert.deepEqual(report.gaps,[]);assert.equal(report.activityEvidence,'not_requested')
const gapReport=JSON.parse(await exportRecordingReport({...ride,points:ride.points.filter((_,i)=>i<5||i>14)},null))
assert.equal(gapReport.gaps.length,1);assert.deepEqual(gapReport.gaps[0].observedDuring,['screen: screen_locked']);assert.deepEqual(gapReport.gaps[0].lastObservedBefore,['rider camera marker: camera_test_start']);assert(!JSON.stringify(gapReport).includes('private-raw'))
assert(!JSON.stringify(report).includes('private-owner'));assert(!JSON.stringify(report).includes('private-bike'))
nativeFail=true;journalFail=true;const unavailable=JSON.parse(await exportRecordingReport({...ride,points:ride.points.slice(0,3)},null));assert.equal(unavailable.activityEvidence,'unavailable')
assert.equal(JSON.parse(await exportRecordingReport({...ride,points:[]},null)).gapAssessment.classification,'unknown');
const before=JSON.stringify(ride);const privateCard=rideRecap(ride,{route:false});assert.deepEqual(privateCard.segments,[]);assert.equal(privateCard.username,null);assert.equal(privateCard.gain,'24 m')
const publicCard=rideRecap(ride,{route:true,username:'rider_one'});assert(publicCard.segments.length>=2);assert.equal(publicCard.username,'@rider_one');assert(!JSON.stringify(publicCard).includes('private-owner'));assert(!JSON.stringify(publicCard).includes('timestamp'));assert.equal(JSON.stringify(ride),before)
const gap=structuredClone(ride);gap.recordingBreaks=[];gap.points[15].timestamp+=16000;assert(rideRecap(gap,{route:true}).segments.length>=2)
assert.equal(rideRecap({...ride,points:[]},{route:true}).gain,'Unavailable');assert.equal(rideRecap(ride,{route:false,username:'<script>'}).username,null)
assert(!recapHtml({...privateCard,title:'</script><script>alert(1)</script>'},'test').includes('</script><script>alert'))
fs.writeFileSync(require('node:path').join(require('node:os').tmpdir(),'cyclebud-recap-preview.html'),recapHtml(publicCard,'preview'))
console.log('PASS native camera evidence, unavailable evidence, privacy defaults, split routes, elevation estimates, immutable rides and script escaping')
})().catch(e=>{console.error(e);process.exitCode=1})
