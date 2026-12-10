const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
if(!fs.existsSync('package.json')||JSON.parse(fs.readFileSync('package.json')).name!=='cyclebud-mobile')throw Error('Run this from your Cycle Bud project folder.')
const commands=["npm run typecheck", "node tests/background-recording.cjs", "node tests/ride-index-integrity.cjs", "node tests/ride-write-recovery.cjs", "node tests/native-permissions.cjs", "node tests/startup-branding.cjs", "node tests/route-map.cjs", "node tests/recording-safeguards.cjs", "node tests/ride-timing.cjs", "node tests/distance-speed.cjs", "node tests/route-quality.cjs", "node tests/post-ride-quality-ui.cjs", "node tests/ride-sync.cjs", "node tests/garage.cjs", "node tests/component-service.cjs", "node tests/maintenance-store.cjs", "node tests/maintenance-ui.cjs", "node tests/guided-sessions.cjs", "node tests/component-ui.cjs", "node tests/component-usage.cjs", "node tests/recording-diagnostics.cjs", "node tests/post-ride-analysis.cjs", "node tests/activity-summary.cjs", "node tests/activity-history-ui.cjs", "node tests/ride-auto-start.cjs", "node tests/rider-preferences.cjs", "node tests/midday-navigation.cjs", "node tests/county-analysis.cjs", "node tests/evening-navigation.cjs", "node tests/offline-sync.cjs", "node tests/cloud-restore.cjs", "node tests/elevation-speed-map.cjs", "node tests/garage-ui.cjs", "node tests/bulk-sync.cjs", "node tests/mvp-navigation.cjs", "node tests/day1-ui.cjs", "node tests/ride-ready.cjs", "node tests/diagnostic-journal.cjs", "node tests/active-restoration.cjs", "node tests/chart-integrity.cjs", "node tests/pause-movement.cjs", "node tests/county-map-state.cjs", "node tests/county-map-drawing.cjs", "node tests/county-presentation.cjs", "node tests/route-arrows.cjs", "node tests/exploration-prototype.cjs","node tests/engine-receipts.cjs","node tests/engine-native-hook.cjs","node tests/field-home.cjs","node tests/release-readiness.cjs"]
commands.push('node tests/kotlin-router.cjs', 'node tests/kotlin-integration.cjs', 'node tests/explore-dashboard.cjs', 'node tests/calendar.cjs', 'node tests/county-map-controls.cjs')
commands.push('node tests/ride-experience-update.cjs','node tests/profile-drafts.cjs','node tests/empty-ride-cleanup.cjs')
commands.push('node tests/navigation-preview.cjs','node tests/ride-cockpit.cjs')
commands.push('node tests/offline-auth-recovery.cjs')
commands.push('node tests/garage-drafts.cjs')
commands.push('node tests/garage-draft-recovery.cjs')
commands.push('node tests/private-places.cjs','node tests/suggest-place.cjs','node tests/workshop-journey.cjs')
commands.push('node tests/destination-review-ui.cjs')
commands.push('node tests/home-dashboard.cjs')
const results=[]
for(const command of commands){
 const args=command==='npm run typecheck'?['node_modules/typescript/bin/tsc','--noEmit']:command.split(' ').slice(1)
 console.log('\nChecking: '+command)
 const started=Date.now(),r=spawnSync(process.execPath,args,{encoding:'utf8',timeout:120000})
 const output=(r.stdout||'')+(r.stderr||'')+(r.error?'\n'+r.error.message:'')
 process.stdout.write(output);results.push({command,exitCode:r.status??1,seconds:(Date.now()-started)/1000,output})
}
fs.mkdirSync('docs',{recursive:true});fs.writeFileSync('docs/midday-local-checks.json',JSON.stringify(results,null,2))
const failed=results.filter(r=>r.exitCode!==0)
console.log('\n'+(results.length-failed.length)+'/'+results.length+' command groups passed. No APK or cloud build was submitted.')
if(failed.length){console.error('Failed: '+failed.map(r=>r.command).join(', '));process.exitCode=1}
