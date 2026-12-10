const fs=require('fs'),crypto=require('crypto')
const release=require('../docs/candidate-files.json')
for(const [p,expected] of Object.entries(release)){if(!fs.existsSync(p)||crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')!==expected){console.error('Candidate file is missing or changed: '+p+'. Extract a fresh copy of the ZIP.');process.exit(1)}}
console.log('Home MVP candidate files match.')
