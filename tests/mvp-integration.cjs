const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process')
const script=path.resolve('scripts/apply-mvp-day1.cjs'),root=fs.mkdtempSync(path.join(os.tmpdir(),'cyclebud-day1-integrate-'))
function fixture(version){
 const dir=path.join(root,version);fs.mkdirSync(path.join(dir,'src/features/auth'),{recursive:true})
 const pkg=JSON.parse(fs.readFileSync('package.json')),config=JSON.parse(fs.readFileSync('app.json')),lock=JSON.parse(fs.readFileSync('package-lock.json'))
 pkg.version=config.expo.version=lock.version=lock.packages[''].version=version
 delete pkg.dependencies['react-native-safe-area-context']
 for(const [name,v]of [['package.json',pkg],['app.json',config],['package-lock.json',lock]])fs.writeFileSync(path.join(dir,name),JSON.stringify(v))
 fs.writeFileSync(path.join(dir,'App.tsx'),"// Authentication stage marker must survive\n"+fs.readFileSync('tests/fixtures/pre-mvp-app.txt'))
 fs.writeFileSync(path.join(dir,'src/features/auth/AuthScreen.tsx'),'const label="v'+version+'"')
 for(const name of ['src/features/ride/RideScreen.tsx','src/features/analysis/PostRideAnalysis.tsx','src/features/settings/RecordingSettings.tsx']){fs.mkdirSync(path.dirname(path.join(dir,name)),{recursive:true});fs.copyFileSync(name,path.join(dir,name))}
 fs.writeFileSync(path.join(dir,'.env'),'EXISTING=preserve\n')
 return dir
}
function run(dir){return cp.spawnSync(process.execPath,[script],{cwd:dir,encoding:'utf8'})}
try{
 for(const version of ['0.7.4-alpha.1','0.7.4-alpha.2']){
  const dir=fixture(version),pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'))),config=JSON.parse(fs.readFileSync(path.join(dir,'app.json')))
  let result=run(dir);assert.equal(result.status,0,result.stderr)
  const next=fs.readFileSync(path.join(dir,'App.tsx'),'utf8'),out=JSON.parse(fs.readFileSync(path.join(dir,'package.json'))),conf=JSON.parse(fs.readFileSync(path.join(dir,'app.json')))
  assert(next.includes('// Authentication stage marker must survive'));assert(next.includes('ObserveRoot'));assert(next.includes('Notifications.addNotificationResponseReceivedListener'));assert(next.includes('restoredView(current, ride, coldStart)'))
  assert(next.includes('<MvpNavigator'));assert.equal(out.version,'0.7.4-alpha.3');assert.equal(out.dependencies['react-native-safe-area-context'],'5.7.0')
  delete out.dependencies['react-native-safe-area-context'];assert.deepEqual(out.dependencies,pkg.dependencies);assert.deepEqual(conf.expo.plugins,config.expo.plugins)
  assert.equal(fs.readFileSync(path.join(dir,'.env'),'utf8'),'EXISTING=preserve\n')
  result=run(dir);assert.equal(result.status,0,result.stderr);assert.equal(fs.readFileSync(path.join(dir,'App.tsx'),'utf8'),next)
  const backups=fs.readdirSync(dir).filter(n=>n.startsWith('mvp-day1-backup-'));assert(backups.every(d=>fs.readdirSync(path.join(dir,d)).every(f=>f.endsWith('.bak'))))
 }
 const dir=fixture('0.7.4-alpha.3');fs.writeFileSync(path.join(dir,'App.tsx'),'// unsupported source')
 const before=fs.readFileSync(path.join(dir,'package.json'),'utf8');assert.notEqual(run(dir).status,0);assert.equal(fs.readFileSync(path.join(dir,'package.json'),'utf8'),before)
 assert(!fs.readdirSync(dir).some(n=>n.startsWith('mvp-day1-backup-')))
 console.log('PASS alpha.1/alpha.2 integration preserves auth/Observe/reminder stage, plugins, dependencies and env; adds only pinned safe-area dependency; idempotent, noncompiled backups and fail-closed source guard')
}finally{fs.rmSync(root,{recursive:true,force:true})}

