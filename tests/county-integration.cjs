const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process')
const script=path.resolve('scripts/apply-county-phase1.cjs')
const app=fs.readFileSync('tests/fixtures/pre-mvp-app.txt','utf8')
// Recover pre-integration shape to test the surgical adapter, not a full App replacement.
const original=app.replace("// County phase 1 navigation\nimport type { CountyAnalysis } from './src/services/passport/countyAnalysis'\n",'')
 .replace("{ name: 'countyMap'; code: string; countyName: string; summaries?: CountyAnalysis[]; summaryAsOf?: string }","{ name: 'countyMap'; code: string; countyName: string }")
 .replace(/<CountyMapScreen key=\{session.user.id\+view.code\}[^\n]+?onClose=\{\(\)=>setView\(\{name:'counties'\}\)\}\/\>/,"<CountyMapScreen key={session.user.id+view.code} code={view.code} name={view.countyName} onClose={()=>setView({name:'counties'})}/>")
 .replace("onOpenCounty={(code,countyName,summaries,summaryAsOf)=>setView({name:'countyMap',code,countyName,summaries,summaryAsOf})}","onOpenCounty={(code,countyName)=>setView({name:'countyMap',code,countyName})}")
const root=fs.mkdtempSync(path.join(os.tmpdir(),'county-integration-'))
try{
 for(const version of ['0.7.3-alpha.19.4','0.7.3-alpha.19.5','0.7.3-alpha.19.6','0.7.3-alpha.19.7']){
  const dir=path.join(root,version);fs.mkdirSync(path.join(dir,'src/features/auth'),{recursive:true})
  fs.writeFileSync(path.join(dir,'App.tsx'),original)
  fs.writeFileSync(path.join(dir,'app.json'),JSON.stringify({expo:{version,plugins:['unchanged']}}))
  fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({version,dependencies:{expo:'57.0.24','existing-native-module':'1.0.0'}}))
  fs.writeFileSync(path.join(dir,'package-lock.json'),JSON.stringify({version,packages:{'':{version,dependencies:{expo:'57.0.24'}}}}))
  fs.writeFileSync(path.join(dir,'src/features/auth/AuthScreen.tsx'),'const label="v'+version+'"')
  let r=cp.spawnSync(process.execPath,[script],{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,r.stderr)
  const next=fs.readFileSync(path.join(dir,'App.tsx'),'utf8');assert(next.includes('summary={view.summaries?.find'));assert(next.includes('onSelectCounty='))
  const deps=JSON.parse(fs.readFileSync(path.join(dir,'package.json'))).dependencies;assert.deepEqual(deps,{expo:'57.0.24','existing-native-module':'1.0.0'})
  r=cp.spawnSync(process.execPath,[script],{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.equal(fs.readFileSync(path.join(dir,'App.tsx'),'utf8'),next)
  assert(fs.readdirSync(dir).filter(n=>n.startsWith('county-phase1-backup-')).every(n=>fs.readdirSync(path.join(dir,n)).every(f=>f.endsWith('.bak'))))
 }
 const dir=path.join(root,'0.7.3-alpha.19.4');fs.writeFileSync(path.join(dir,'App.tsx'),'// customized unsupported navigation')
 const before=fs.readFileSync(path.join(dir,'package.json'),'utf8'),r=cp.spawnSync(process.execPath,[script],{cwd:dir,encoding:'utf8'})
 assert.notEqual(r.status,0);assert.equal(fs.readFileSync(path.join(dir,'package.json'),'utf8'),before)
 console.log('PASS 19.4–19.7 integration, preserved dependencies, idempotent navigation adapter, noncompiled backups and fail-closed unsupported source')
}finally{fs.rmSync(root,{recursive:true,force:true})}
