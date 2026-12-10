const fs=require('node:fs'),path=require('node:path'),h=require('./ui-harness.cjs'),Module=require('node:module')
require('react').useMemo=fn=>fn()
const loader=Module._load
Module._load=function(n,p,m){if(n.endsWith('/recordingReadiness'))return{readRecordingReadiness:async()=>({location:'Location permissions granted',notifications:'granted'})};if(n.endsWith('/rideVerification'))return{};if(n==='react-native-webview')return {WebView:'WebView'};if(n.endsWith('/RideCounties')||n==='./RideCounties')return {RideCounties:()=>({type:'Text',props:{children:'Counties crossed · Sync this ride to calculate county coverage.'}})};if(n.endsWith('/sharing/RideRecap'))return{RideRecap:'RideRecap'};if(n.endsWith('/rideDiagnosticJournal'))return{readDiagnosticJournal:async()=>null};if(n.endsWith('/exportRecordingReport'))return{};return loader.call(this,n,p,m)}
const {RideScreen}=require('../src/features/ride/RideScreen.tsx');
const {RideReadyView}=require('../src/features/ride/RideReadyView.tsx'),{RideCockpit}=require('../src/features/ride/RideCockpit.tsx'),{RideAction}=require('../src/features/ride/RideAction.tsx'),{RideCompletion}=require('../src/features/ride/RideCompletion.tsx'),{PostRideAnalysis}=require('../src/features/analysis/PostRideAnalysis.tsx'),{ProfileScreen}=require('../src/features/profile/ProfileScreen.tsx'),{AppShell}=require('../src/features/navigation/AppShell.tsx')
const out=path.resolve('docs/v08-ui-preview');fs.mkdirSync(out,{recursive:true})
const scale=Number(process.argv[2]||1)
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function flatten(v){if(!v)return {};if(Array.isArray(v))return Object.assign({},...v.map(flatten));if(typeof v==='function')return flatten(v({pressed:false}));return v}
function css(value){
 const style=flatten(value),result=[]
 const directional={paddingHorizontal:['padding-left','padding-right'],paddingVertical:['padding-top','padding-bottom'],marginHorizontal:['margin-left','margin-right'],marginVertical:['margin-top','margin-bottom']}
 for(let [key,v]of Object.entries(style)){
  if(v===undefined||v===null)continue
  if(key==='flex'){result.push('flex:'+v+' 1 0%');continue}
  if(key==='transform'){result.push('transform:'+v.map(o=>Object.entries(o).map(([k,v])=>k+'('+v+')').join(' ')).join(' '));continue}
  const names=directional[key]||[key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())]
  if(typeof v==='number'&&['fontSize','lineHeight'].includes(key))v*=scale
  for(const name of names)result.push(name+':'+(typeof v==='number'&&!['opacity','font-weight','flex-grow','flex-shrink','z-index','order'].includes(name)?v+'px':v))
 }
 return result.join(';')
}
function html(t,inText=false){
 if(t===null||t===undefined||typeof t==='boolean')return ''
 if(typeof t==='string'||typeof t==='number')return esc(t)
 if(Array.isArray(t))return t.map(x=>html(x,inText)).join('')
 if(t.type==='StatusBar')return ''
 if(t.type==='Image' && typeof t.props?.source==='string')return '<img alt="Cycle Bud" style="'+css(t.props.style)+'" src="data:image/png;base64,'+fs.readFileSync(t.props.source).toString('base64')+'">'
 if(t.type==='WebView'){const source=t.props?.source?.html??'';if(source.includes('<svg'))return '<iframe title="Chart" style="border:0;width:100%;height:100%" srcdoc="'+esc(source)+'"></iframe>';return '<div style="height:100%;display:flex;align-items:center;justify-content:center;background:#E7EAE1;color:#52614F;padding:24px">Map container · live tiles are checked on the device</div>'}

 const p=t.props??{},children=[p.children].flat(Infinity)
 if(t.type==='ScrollView'||t.type==='FlatList'){
  const inner=t.type==='FlatList'?children:p.children
  return '<div class="scroll" style="'+css(p.style)+'"><div class="view" style="'+css(p.contentContainerStyle)+'">'+html(inner)+'</div></div>'
 }
 const isText=t.type==='Text',tag=isText?'span':p.accessibilityRole==='button'||t.type==='Pressable'?'button':'div'
 const role=p.accessibilityRole?' role="'+esc(p.accessibilityRole)+'"':''
 const disabled=p.disabled?' disabled aria-disabled="true"':''
 const selected=p.accessibilityState?.selected!==undefined?' aria-selected="'+p.accessibilityState.selected+'"':''
 return '<'+tag+' class="'+(isText?'text'+(inText?' inline':''):'view')+'"'+role+disabled+selected+' style="'+css(p.style)+'">'+children.map(ch=>html(ch,isText||inText)).join('')+'</'+tag+'>'
}
async function make(name,Component,props,section){
 h.reset()
 h.render(Component,props);await h.settle()
 const content=h.render(Component,props)
 const shell=section==='ride'?{type:'View',props:{style:{flex:1},children:content}}:h.expand(AppShell({section,onSection(){},onRide(){},onProfile(){},children:content}))
 const cssText='*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;font-family:Arial,sans-serif;background:#F6F7F2;color:#1D231B;font-size:14px}button{font:inherit;color:inherit;text-align:inherit;appearance:none;border:0 solid transparent;padding:0;background:transparent;min-width:0}.view{display:flex;flex-direction:column;position:relative;flex-shrink:0;min-width:0;min-height:0;border:0 solid transparent}.text{display:block;flex-shrink:0;white-space:pre-wrap;overflow-wrap:anywhere;border:0 solid transparent}.text.inline{display:inline}.scroll{display:block;flex:1;min-height:0;overflow:auto}.root{height:100%;display:flex;padding-top:24px;padding-bottom:20px}.root>.view{min-height:0}button:disabled{cursor:default}::-webkit-scrollbar{width:3px}::-webkit-scrollbar-thumb{background:#DCE3D5}'
 fs.writeFileSync(path.join(out,name+'.html'),'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cycle Bud '+name+' UI rendering preview</title><style>'+cssText+'</style></head><body><div class="root">'+html(shell)+'</div></body></html>')
}
;(async()=>{
 const noop=()=>{},now=Date.now(),ride={...h.data.ride,id:'visual-fixture',lifecycle:'active',distanceMethod:'segments_v2',startedAt:new Date(now-600000).toISOString(),createdAt:new Date(now-600000).toISOString(),endedAt:new Date(now).toISOString(),recordingBreaks:[],recordingBreaksComplete:true,metrics:{distanceKm:3.24,durationSec:600,pausedTimeSec:20,movingTimeSec:580},points:Array.from({length:20},(_,i)=>({latitude:-1.28+i*.0001,longitude:36.82+i*.0001,timestamp:now-60000+i*3000,accuracyM:5,speedMps:3+i*.2,altitudeM:1600+i,altitudeAccuracyM:5}))}
 const ready={ride:{...ride,lifecycle:'ready'},readiness:{location:'Location permissions granted',notifications:'granted'},setupError:'',message:'',busy:false,onStart:noop,onChooseBike:noop,onSettings:noop,onClose:noop,closeLabel:'Back to Home'}
 await make('ready-'+scale,RideReadyView,ready,'ride')
 function Cockpit({health,lifecycle='active'}){return {type:'ScrollView',props:{contentContainerStyle:{padding:20,gap:16},children:[{type:'Text',props:{style:{fontSize:28,fontWeight:'700',color:'#233E28'},children:'Ride recording'}},RideCockpit({ride:{...ride,lifecycle},health,speed:22.4,elapsed:600,paused:20,peak:31.7,ascent:24,descent:12}),RideAction({title:lifecycle==='paused'?'Resume':'Pause',onPress:noop}),RideAction({title:'End Ride',color:'#b5482a',onPress:noop}),{type:'Text',props:{children:'Synthetic layout fixture · not ride evidence'}}]}}}
 h.data.recoverable=ride;await make('active-screen-'+scale,RideScreen,{session:{user:{id:'owner'}},initialRide:ride,onClose:noop},'ride');h.data.recoverable=null;
 await make('cockpit-'+scale,Cockpit,{health:{state:'RECORDING_HEALTHY',text:'GPS point saved 1s ago.',warning:false}},'ride')
 await make('delayed-'+scale,Cockpit,{health:{state:'GPS_DELIVERY_DEGRADED',text:'Last saved GPS fix · 12s. No recent saved fix.',warning:true}},'ride')
 await make('paused-'+scale,Cockpit,{lifecycle:'paused',health:{state:'RECORDING_STOPPED',text:'Paused — GPS recording is stopped.',warning:false}},'ride')
 await make('saving-'+scale,RideCompletion,{phase:'saving'},'ride')
 await make('review-'+scale,PostRideAnalysis,{ride:{...ride,lifecycle:'saved'},busy:false,message:'Ride saved on this phone.',recordingError:null,verificationText:null,onSave:noop,onSync:noop,onVerify:noop,onMap:noop,onDiscard:noop,onClose:noop,closeLabel:'Back to Home'},'ride')
 await make('profile-'+scale,ProfileScreen,{session:{user:{id:'owner',email:'rider@example.invalid'}},onGarage:noop,onHistory:noop,onSettings:noop,onCounties:noop,onSync:noop},'profile')
 h.reset();console.log('Rendered actual component layouts with synthetic fixtures; not Android verification.')
})().catch(e=>{console.error(e);process.exitCode=1})
