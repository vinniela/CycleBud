// Preserve the installed authentication/Observe/reminder stage while integrating Day 1 navigation.
const fs=require('node:fs'),path=require('node:path')
const version='0.7.4-alpha.3',safeArea='5.7.0',allowed=['0.7.4-alpha.1','0.7.4-alpha.2',version]
const config=JSON.parse(fs.readFileSync('app.json','utf8')),pkg=JSON.parse(fs.readFileSync('package.json','utf8')),lock=JSON.parse(fs.readFileSync('package-lock.json','utf8'))
if(!allowed.includes(config.expo.version)||!allowed.includes(pkg.version)||!allowed.includes(lock.version))throw Error('Apply the county Phase 1 source update first. Unsupported source version; no files were changed.')
if(config.expo.extra?.eas?.projectId!=='973490d7-8c67-4d9b-93f3-6100eca27b86'||config.expo.android?.package!=='ke.cyclebud.mobile')throw Error('Unexpected Expo project/package; no files were changed.')
let app=fs.readFileSync('App.tsx','utf8')
if(!app.includes('// MVP day 1 navigation')){
 if(!app.includes('// County phase 1 navigation')||!app.includes('function CycleBudApp()')||!app.includes("if (!session) return <AuthScreen />"))throw Error('App differs from the audited source. Keep your backup and share App.tsx; no files were changed.')
 const type=/type AppView =[\s\S]*?\n\nfunction CycleBudApp\(\)/
 if(!type.test(app))throw Error('Navigation type differs; no files were changed.')
 app=app.replace(type,'function CycleBudApp()')
 const launch=app.indexOf('  const launch ='),fallback=app.indexOf('function StartupErrorFallback()')
 if(launch<0||fallback<launch)throw Error('Navigation boundaries differ; no files were changed.')
 app=app.slice(0,launch)+"  return <MvpNavigator key={session.user.id} session={session} view={view} setView={setView} />\n}\n\n"+app.slice(fallback)
 const restoreEffect="  useEffect(() => {\n    if (!session) return\n    let alive = true, sequence = 0"
 const restoreStart=app.indexOf(restoreEffect)
 const effect="  useEffect(() => {\n    if (!session) return\n    let alive = true, sequence = 0, first = true\n    const restore = async () => {\n      const ticket = ++sequence, coldStart = first\n      first = false\n      try {\n        const ride = await findRecoverableRide(session.user.id)\n        if (alive && ticket === sequence && ride && ['active', 'paused'].includes(ride.lifecycle)) {\n          setView(current => restoredView(current, ride, coldStart))\n        }\n      } catch { /* Keep navigation usable; Home exposes recovery errors. */ }\n    }\n    void restore()\n    const sub = AppState.addEventListener('change', state => { if (state === 'active') void restore() })\n    return () => { alive = false; sequence++; sub.remove() }\n  }, [session?.user.id])\n\n"
 if(restoreStart>=0){
  const ending=app.indexOf('  }, [session?.user.id])',restoreStart)
  if(ending<0)throw Error('Restoration effect differs; no files were changed.')
  app=app.slice(0,restoreStart)+effect+app.slice(ending+'  }, [session?.user.id])'.length)
 }else{
  const ready=app.indexOf('  if (!ready)')
  if(ready<0)throw Error('Startup boundary differs; no files were changed.')
  app=app.slice(0,ready)+effect+app.slice(ready)
 }
 app="// MVP day 1 navigation\nimport { MvpNavigator } from './src/features/navigation/MvpNavigator'\nimport { restoredView, type AppView } from './src/domain/navigation/appView'\n"+app
}
const authPath='src/features/auth/AuthScreen.tsx',auth=fs.readFileSync(authPath,'utf8')
if(!/v0\.7\.4-alpha\.[123]/.test(auth))throw Error('Unexpected sign-in version label; no files were changed.')
const labelFiles=['src/features/ride/RideScreen.tsx','src/features/analysis/PostRideAnalysis.tsx','src/features/settings/RecordingSettings.tsx']
const labels=labelFiles.map(name=>[name,fs.readFileSync(name,'utf8')])
const backup=path.join(process.cwd(),'mvp-day1-backup-'+Date.now());fs.mkdirSync(backup)
for(const name of ['App.tsx','app.json','package.json','package-lock.json'])fs.copyFileSync(name,path.join(backup,name+'.bak'))
fs.writeFileSync(path.join(backup,'AuthScreen.tsx.bak'),auth)
for(const [name,value]of labels)fs.writeFileSync(path.join(backup,path.basename(name)+'.bak'),value)
config.expo.version=pkg.version=lock.version=lock.packages[''].version=version
pkg.dependencies['react-native-safe-area-context']=safeArea
pkg.scripts['test:bulk-sync']='node tests/bulk-sync.cjs'
pkg.scripts['test:mvp-navigation']='node tests/mvp-navigation.cjs'
pkg.scripts['test:day1-ui']='node tests/day1-ui.cjs'
pkg.scripts['test:garage-ui']='node tests/garage-ui.cjs'
fs.writeFileSync('App.tsx',app)
fs.writeFileSync(authPath,auth.replace(/v0\.7\.4-alpha\.[123]/g,'v'+version))
for(const [name,value]of labels)fs.writeFileSync(name,value.replace(/Alpha\.19(?:\.\d+)?\s*[•·]\s*/g,''))
for(const [name,value]of [['app.json',config],['package.json',pkg],['package-lock.json',lock]])fs.writeFileSync(name,JSON.stringify(value,null,2)+'\n')
console.log('Day 1 integrated: '+version+'. Auth, Observe, reminder stage and native plugins retained. Run npm install --package-lock-only --ignore-scripts, then npm ci. Metadata backup: '+path.basename(backup))

