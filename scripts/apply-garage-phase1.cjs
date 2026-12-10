// Garage foundation update: preserve App navigation, dependency graph and native configuration.
const fs=require('node:fs'),path=require('node:path')
const root=process.cwd(),version='0.7.4-alpha.2'
const names=['app.json','package.json','package-lock.json']
const [config,pkg,lock]=names.map(n=>JSON.parse(fs.readFileSync(n,'utf8')))
const allowed=['0.7.4-alpha.1',version]
if(!allowed.includes(config.expo.version)||!allowed.includes(pkg.version)||!allowed.includes(lock.version)||
 !lock.packages?.['']||!allowed.includes(lock.packages[''].version))throw Error('Apply the tested county Phase 1 update first. Unsupported version; no metadata was changed.')
if(config.expo.extra?.eas?.projectId!=='973490d7-8c67-4d9b-93f3-6100eca27b86'||
 config.expo.android?.package!=='ke.cyclebud.mobile'||pkg.name!=='cyclebud-mobile')throw Error('Unexpected project identity; no metadata was changed.')
const app=fs.readFileSync('App.tsx','utf8')
if(!app.includes('// County phase 1 navigation')||!app.includes('<GarageScreen'))throw Error('Unrecognised current navigation; keep your backup and send the current source for integration.')
const authPath='src/features/auth/AuthScreen.tsx',auth=fs.readFileSync(authPath,'utf8')
if(!/v0\.7\.4-alpha\.[12]/.test(auth))throw Error('Version label differs from the audited source; no metadata was changed.')
const backup=path.join(root,'garage-phase1-backup-'+Date.now());fs.mkdirSync(backup)
for(const name of names)fs.copyFileSync(name,path.join(backup,name+'.bak'))
fs.writeFileSync(path.join(backup,'AuthScreen.tsx.bak'),auth)
config.expo.version=version;pkg.version=version;lock.version=version;lock.packages[''].version=version
pkg.scripts['test:garage-ui']='node tests/garage-ui.cjs'
for(const [name,value]of [[names[0],config],[names[1],pkg],[names[2],lock]])fs.writeFileSync(name,JSON.stringify(value,null,2)+'\n')
fs.writeFileSync(authPath,auth.replace(/v0\.7\.4-alpha\.[12]/g,'v'+version))
console.log('Garage foundation update applied: '+version+'. Dependencies, native plugins and App navigation preserved. Metadata backup: '+path.basename(backup))

