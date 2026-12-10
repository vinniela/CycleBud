const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process')
const script=path.resolve('scripts/apply-garage-phase1.cjs'),root=fs.mkdtempSync(path.join(os.tmpdir(),'cyclebud-garage-integration-'))
function fixture(stage){
 const dir=path.join(root,stage);fs.mkdirSync(path.join(dir,'src/features/auth'),{recursive:true})
 for(const name of ['App.tsx','app.json','package.json','package-lock.json','src/features/auth/AuthScreen.tsx'])fs.copyFileSync(name,path.join(dir,name))
 fs.copyFileSync('tests/fixtures/pre-mvp-app.txt',path.join(dir,'App.tsx'))
 const config=JSON.parse(fs.readFileSync(path.join(dir,'app.json'))),pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'))),lock=JSON.parse(fs.readFileSync(path.join(dir,'package-lock.json')))
 config.expo.version=pkg.version=lock.version=lock.packages[''].version='0.7.4-alpha.1'
 if(stage==='without-reminder'){
  delete pkg.dependencies['expo-notifications']
  config.expo.plugins=config.expo.plugins.filter(p=>(Array.isArray(p)?p[0]:p)!=='expo-notifications')
 }
 for(const [n,v]of [['app.json',config],['package.json',pkg],['package-lock.json',lock]])fs.writeFileSync(path.join(dir,n),JSON.stringify(v,null,2)+'\n')
 fs.writeFileSync(path.join(dir,'src/features/auth/AuthScreen.tsx'),'const version="v0.7.4-alpha.1"')
 fs.writeFileSync(path.join(dir,'.env'),'PRIVATE_MARKER=keep\n')
 return dir
}
function run(dir){return cp.spawnSync(process.execPath,[script],{cwd:dir,encoding:'utf8'})}
try{
 for(const stage of ['current','without-reminder']){
  const dir=fixture(stage),app=fs.readFileSync(path.join(dir,'App.tsx'),'utf8'),beforePkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'))),beforeConfig=JSON.parse(fs.readFileSync(path.join(dir,'app.json'))),beforeLock=JSON.parse(fs.readFileSync(path.join(dir,'package-lock.json')))
  const result=run(dir);assert.equal(result.status,0,result.stderr)
  assert.equal(fs.readFileSync(path.join(dir,'App.tsx'),'utf8'),app)
  const pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'))),config=JSON.parse(fs.readFileSync(path.join(dir,'app.json'))),lock=JSON.parse(fs.readFileSync(path.join(dir,'package-lock.json')))
  assert.equal(pkg.version,'0.7.4-alpha.2');assert.equal(config.expo.version,pkg.version);assert.equal(lock.version,pkg.version);assert.equal(lock.packages[''].version,pkg.version)
  assert.deepEqual(pkg.dependencies,beforePkg.dependencies);assert.deepEqual(pkg.devDependencies,beforePkg.devDependencies)
  assert.deepEqual(config.expo.plugins,beforeConfig.expo.plugins);assert.deepEqual(config.expo.android,beforeConfig.expo.android)
  lock.version=beforeLock.version;lock.packages[''].version=beforeLock.packages[''].version;assert.deepEqual(lock,beforeLock)
  assert.equal(fs.readFileSync(path.join(dir,'.env'),'utf8'),'PRIVATE_MARKER=keep\n')
  const repeat=run(dir);assert.equal(repeat.status,0,repeat.stderr)
  const backups=fs.readdirSync(dir).filter(n=>n.startsWith('garage-phase1-backup-'))
  assert(backups.length>=1)
  for(const backup of backups)assert(fs.readdirSync(path.join(dir,backup)).every(n=>n.endsWith('.bak')))
 }
 const bad=fixture('unsupported'),pkgPath=path.join(bad,'package.json'),pkg=JSON.parse(fs.readFileSync(pkgPath));pkg.version='0.8.0';fs.writeFileSync(pkgPath,JSON.stringify(pkg))
 const before=fs.readFileSync(pkgPath,'utf8');assert.notEqual(run(bad).status,0);assert.equal(fs.readFileSync(pkgPath,'utf8'),before)
 assert.equal(fs.readdirSync(bad).some(n=>n.startsWith('garage-phase1-backup-')),false)
 console.log('PASS adapter preserves navigation, dependencies, native config, lock graph and env; idempotent; metadata backups do not compile; unsupported source fails before writes')
}finally{fs.rmSync(root,{recursive:true,force:true})}

