// Integrate only county navigation/version labels. Preserve the user's recording feature stage.
const fs=require('node:fs'),path=require('node:path')
const root=process.cwd(),appFile=path.join(root,'App.tsx')
const version='0.7.4-alpha.1',allowed=['0.7.3-alpha.19.4','0.7.3-alpha.19.5','0.7.3-alpha.19.6','0.7.3-alpha.19.7',version]
const appConfig=JSON.parse(fs.readFileSync('app.json','utf8')),pkg=JSON.parse(fs.readFileSync('package.json','utf8')),lock=JSON.parse(fs.readFileSync('package-lock.json','utf8'))
if(!allowed.includes(appConfig.expo.version)||!allowed.includes(pkg.version))throw Error('Unsupported source version. Keep your backup and compare the county integration before proceeding.')
let app=fs.readFileSync(appFile,'utf8')
if(!app.includes('// County phase 1 navigation')){
 const oldType="{ name: 'countyMap'; code: string; countyName: string }"
 const oldMap="<CountyMapScreen key={session.user.id+view.code} code={view.code} name={view.countyName} onClose={()=>setView({name:'counties'})}/>"
 const oldSelect="onOpenCounty={(code,countyName)=>setView({name:'countyMap',code,countyName})}"
 for(const token of [oldType,oldMap,oldSelect])if(app.split(token).length!==2)throw Error('App.tsx differs from the audited navigation. No files were changed. Share the current source for integration.')
 app="// County phase 1 navigation\nimport type { CountyAnalysis } from './src/services/passport/countyAnalysis'\n"+app
 app=app.replace(oldType,"{ name: 'countyMap'; code: string; countyName: string; summaries?: CountyAnalysis[]; summaryAsOf?: string }")
 app=app.replace(oldMap,"<CountyMapScreen key={session.user.id+view.code} code={view.code} name={view.countyName} summary={view.summaries?.find(c=>c.code===view.code)} summaryAsOf={view.summaryAsOf} onSelectCounty={(code,countyName)=>setView({name:'countyMap',code,countyName,summaries:view.summaries,summaryAsOf:view.summaryAsOf})} onClose={()=>setView({name:'counties'})}/>")
 app=app.replace(oldSelect,"onOpenCounty={(code,countyName,summaries,summaryAsOf)=>setView({name:'countyMap',code,countyName,summaries,summaryAsOf})}")
}
const backup=path.join(root,'county-phase1-backup-'+Date.now());fs.mkdirSync(backup)
for(const name of ['App.tsx','app.json','package.json','package-lock.json'])fs.copyFileSync(name,path.join(backup,name+'.bak'))
const authPath='src/features/auth/AuthScreen.tsx';let auth=fs.readFileSync(authPath,'utf8');fs.writeFileSync(path.join(backup,'AuthScreen.tsx.bak'),auth)
auth=auth.replace(/v0\.7\.3-alpha\.19\.[4-7]/g,'v'+version)
appConfig.expo.version=version;pkg.version=version;lock.version=version;lock.packages[''].version=version
fs.writeFileSync(appFile,app);fs.writeFileSync(authPath,auth)
for(const [name,value]of [['app.json',appConfig],['package.json',pkg],['package-lock.json',lock]])fs.writeFileSync(name,JSON.stringify(value,null,2)+'\n')
console.log('County integration applied: '+version+'. Existing dependencies and recording stage preserved. Backup: '+path.basename(backup))
