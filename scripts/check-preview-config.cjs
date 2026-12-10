const e=process.env,fail=[]
try{const u=new URL(e.EXPO_PUBLIC_SUPABASE_URL);if(u.protocol!=='https:')throw Error()}catch{fail.push('EXPO_PUBLIC_SUPABASE_URL')}
let key=e.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'',publicKey=key.startsWith('sb_publishable_')&&key.length>22
try{publicKey ||= JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{}
if(!publicKey)fail.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (must be a client key)')
if(!/^pk\.[^.]+\..+$/.test(e.EXPO_PUBLIC_MAPBOX_TOKEN||''))fail.push('EXPO_PUBLIC_MAPBOX_TOKEN (public pk. token)')
if(fail.length){console.error('Build stopped. Configure the following in the linked EAS preview environment, then retry: '+fail.join(', '));process.exit(1)}
console.log('Preview configuration present. Values have not been printed or tested against the services.')
