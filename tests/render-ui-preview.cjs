const fs=require('node:fs'),path=require('node:path'),h=require('./ui-harness.cjs')
const {HomeScreen}=require('../src/features/home/HomeScreen.tsx'),{ExploreScreen}=require('../src/features/explore/ExploreScreen.tsx'),{ProfileScreen}=require('../src/features/profile/ProfileScreen.tsx'),{SyncQueueScreen}=require('../src/features/sync/SyncQueueScreen.tsx'),{AppShell}=require('../src/features/navigation/AppShell.tsx')
const {RideReadyView}=require('../src/features/ride/RideReadyView.tsx')
const out=path.resolve('docs/ui-preview');fs.mkdirSync(out,{recursive:true})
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
 const session={user:{id:'owner',email:'rider@example.invalid'}}
 const home={session,onStartRide(){},onRecoverRide(){},onOpenHistory(){},onOpenGarage(){},onOpenSettings(){},onChangeBike(){},onOpenCounties(){},onOpenSync(){}}
 await make(scale===1?'home':'home-large-text',HomeScreen,home,'home')
 const ready={ride:{...h.data.ride,lifecycle:'ready'},readiness:{location:'Location permissions granted',notifications:'granted'},setupError:'',message:'',busy:false,onStart(){},onChooseBike(){},onSettings(){},onClose(){},closeLabel:'Back to Home'}
 await make(scale===1?'ride-ready-bike':'ride-ready-large-text',RideReadyView,ready,'ride')
 if(scale!==1)return
 await make('ride-ready-no-bike',RideReadyView,{...ready,ride:{...ready.ride,bikeId:null,bikeName:null}},'ride')
 await make('ride-ready-error',RideReadyView,{...ready,readiness:{location:'Phone location is off',notifications:'denied'},message:'Turn on location, then try Start Ride again.'},'ride')
 await make('explore',ExploreScreen,{onCounties(){}},'explore')
 await make('profile',ProfileScreen,{session,onGarage(){},onHistory(){},onSettings(){},onCounties(){},onSync(){}},'profile')
 h.reset();h.data.queue={...h.data.queue,total:3,attempted:3,synced:2,failed:1,remaining:0,busy:false,items:[{rideId:'example',title:'Example ride',startedAt:h.data.ride.startedAt,status:'failed',error:'Geometry verification failed. Ride remains on this phone.'}]}
 h.render(SyncQueueScreen,{userId:'owner',onClose(){},onRide(){}});await h.settle()
 const shell=h.expand(AppShell({section:'profile',onSection(){},onRide(){},onProfile(){},children:h.render(SyncQueueScreen,{userId:'owner',onClose(){},onRide(){}})}))
 fs.writeFileSync(path.join(out,'sync.html'),fs.readFileSync(path.join(out,'profile.html'),'utf8').replace(/<div class="root">[\s\S]*<\/div><\/body>/,'<div class="root">'+html(shell)+'</div></body>'))
 console.log('Generated HTML layout previews from actual component trees; sample data only; not native Android screenshots.')
})().catch(e=>{console.error(e);process.exitCode=1})

