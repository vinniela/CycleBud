import {useEffect,useMemo,useRef,useState} from 'react'
import {AppState,Image,StyleSheet,Text,View} from 'react-native'
import {WebView} from 'react-native-webview'
import type {LocalRide} from '../../domain/rides/types'
import {RideAction as Button} from '../ride/RideAction'
import {directionsUrl,parseRoute,validCoordinate,fixIsFresh,type Coordinate,type Route} from './navigation'
import {mapHtml} from './mapHtml'
const token=process.env.EXPO_PUBLIC_MAPBOX_TOKEN??''
// Read-only consumer of imported, persisted recorder points. Never owns GPS or a ride command.
export function NavigationPanel({ride,now,acceptAfter}:{ride:LocalRide;now:number;acceptAfter:number|null}) {
 const [open,setOpen]=useState(false),[destination,setDestination]=useState<Coordinate|null>(null),[route,setRoute]=useState<Route|null>(null),[step,setStep]=useState<number|null>(null),[message,setMessage]=useState('Ride without a map, or explore a route when safely stopped.'),[busy,setBusy]=useState(false),[mapEpoch,setMapEpoch]=useState(0)
 const [interactive,setInteractive]=useState(false),[ready,setReady]=useState(false),[snapshot,setSnapshot]=useState<Coordinate|null>(null)
 const web=useRef<WebView>(null),generation=useRef(0),alive=useRef(false),lock=useRef(false),request=useRef<AbortController|null>(null)
 const last=ride.points.at(-1),point=last?[last.longitude,last.latitude] as Coordinate:null
 const fresh=!!last&&ride.lifecycle==='active'&&last.timestamp>=(acceptAfter??Date.parse(ride.startedAt??ride.createdAt))&&fixIsFresh(last.timestamp,last.accuracyM??null,now)&&validCoordinate(point)
 useEffect(()=>{if(open&&!snapshot&&validCoordinate(point))setSnapshot(point)},[open,snapshot,last])
 const source=useMemo(()=>({html:mapHtml(token)}),[])
 const cancel=()=>{generation.current++;request.current?.abort()}
 useEffect(()=>{alive.current=true;const sub=AppState.addEventListener('change',state=>{if(state!=='active'){cancel();setMessage('Route request stopped while away. Recording is unchanged.')}});return()=>{alive.current=false;cancel();sub.remove()}},[])
 useEffect(()=>{cancel();setRoute(null);setDestination(null);setStep(null)},[ride.id])
 useEffect(()=>{if(ride.lifecycle!=='active')cancel()},[ride.lifecycle])
 const send=()=>web.current?.injectJavaScript(`window.labUpdate?.(${JSON.stringify({point:validCoordinate(point)?point:null,route:route?.geometry}).replace(/</g,'\\u003c')});true;`)
 useEffect(()=>{send()},[last,route,open])
 const preview=async()=>{
  if(lock.current||!destination||!last||!fresh)return
  // Recheck at the moment of the tap, not only the last UI tick.
  if(!fixIsFresh(last.timestamp,last.accuracyM??null)){setMessage('Wait for a fresh, accurate saved GPS fix.');return}
  lock.current=true;setBusy(true);setRoute(null);setStep(null)
  const version=++generation.current,controller=new AbortController();request.current=controller;const timeout=setTimeout(()=>controller.abort(),12000)
  try{
   const response=await fetch(directionsUrl(token,[last.longitude,last.latitude],destination),{signal:controller.signal})
   if(!response.ok)throw Error('Route provider unavailable (HTTP '+response.status+').')
   const value=parseRoute(await response.json())
   if(alive.current&&version===generation.current){setRoute(value);setMessage('Planned route only. Check road access and suitability before following it.')}
  }catch(e){if(alive.current&&version===generation.current)setMessage(controller.signal.aborted?'Request timed out. Retry when connected; recording continues.':e instanceof Error?e.message:'Route unavailable. Recording continues.')}
  finally{clearTimeout(timeout);lock.current=false;if(alive.current)setBusy(false)}
 }
 const steps=route?.legs.flatMap(l=>l.steps)??[]
 return <View style={s.card}><Text style={s.eyebrow}>OPTIONAL · EXPERIMENTAL</Text><Text style={s.title}>A direction to explore</Text>
 <Text style={s.body}>Online cycling route preview. Opening the map contacts Mapbox; requesting a route sends your current location and destination. Planned routes never count as recorded distance.</Text>
 <Button title={open?'Close navigation map':'Open optional map'} onPress={()=>{cancel();setReady(false);setInteractive(false);setSnapshot(null);setDestination(null);setRoute(null);setStep(null);setOpen(v=>!v)}}/>
 {open?<>
 {token.startsWith('pk.')&&!interactive?<View>{snapshot?<Image key={mapEpoch} accessibilityLabel="Street map of last saved position" style={{width:'100%',height:220}} resizeMode="contain" source={{uri:'https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/pin-s+3e6e8e('+snapshot.join(',')+')/'+snapshot.join(',')+',14/560x360?access_token='+encodeURIComponent(token)}} onError={()=>setMessage('Street map image unavailable. Retry when connected.')} />:<Text>Waiting for a saved position.</Text>}<Button title="Refresh position map" onPress={()=>{setSnapshot(validCoordinate(point)?point:null);setMapEpoch(v=>v+1)}}/><Button title="Open interactive route map" onPress={()=>{setReady(false);setInteractive(true);setMessage('Loading interactive streets…')}}/></View>:token.startsWith('pk.')?<View style={s.map}><WebView nestedScrollEnabled key={mapEpoch} ref={web} source={source} originWhitelist={['*']} geolocationEnabled={false} allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false} mixedContentMode="never" setSupportMultipleWindows={false} onShouldStartLoadWithRequest={r=>r.url==='about:blank'}
 onError={()=>{setReady(false);setMessage('Map unavailable. Use the position map.')}} onRenderProcessGone={()=>{setReady(false);setMessage('Map renderer stopped. Use the position map.')}}
 onMessage={e=>{try{const v=JSON.parse(e.nativeEvent.data);if(v.ready){setReady(true);setMessage('Drag to pan, pinch to zoom, or twist two fingers to rotate. Tap to pin a destination.');send()}else if(v.error){setReady(false);setMessage('Interactive map unavailable. Use the position map or retry.')}else if(ready&&validCoordinate(v.pin)){cancel();setDestination(v.pin);setRoute(null);setStep(null);setMessage('Destination pinned. Request a cycling route when safely stopped.')}}catch{setMessage('Map message unavailable. Try the map again.')}}}/></View>:<Text style={s.notice}>Map setup needed: add EXPO_PUBLIC_MAPBOX_TOKEN (a public pk. token) to the preview build environment. You can still record normally.</Text>}
 <Text style={s.body}>{fresh?'Recent saved location available.':'Waiting for a fresh, accurate saved location from the active recorder.'} {interactive?(ready?'Tap the map to pin a destination.':'Destination selection is unavailable until streets load.'):'Blue marker: position when this map was refreshed.'}</Text>
 <Button title={busy?'Requesting route…':'Preview cycling route'} disabled={!ready||busy||!fresh||!destination||!token.startsWith('pk.')} onPress={()=>void preview()}/>
 {interactive?<Button title="Use position map" onPress={()=>{cancel();setDestination(null);setRoute(null);setStep(null);setInteractive(false);setReady(false)}}/>:null}
 {interactive&&token.startsWith('pk.')?<Button title="Reload map" disabled={busy} onPress={()=>{cancel();setReady(false);setRoute(null);setDestination(null);setStep(null);setMapEpoch(v=>v+1)}}/>:null}
 {route?<><Text style={s.route}>{(route.distance/1000).toFixed(2)} km planned · {Math.round(route.duration/60)} min provider estimate</Text><Button title="Review turn instructions" onPress={()=>setStep(0)}/></>:null}
 {step!==null?<View style={s.instructions}><Text style={s.body}>Manual instruction {step+1}/{steps.length}</Text><Text style={s.title}>{steps[step]?.maneuver.instruction??'No further instructions'}</Text><Button title="Previous instruction" disabled={step===0} onPress={()=>setStep(step-1)}/><Button title="Next instruction (manual)" disabled={step>=steps.length-1} onPress={()=>setStep(step+1)}/><Button title="Stop instructions · keep recording" onPress={()=>setStep(null)}/></View>:null}
 <Text style={s.notice}>No automatic turn-by-turn, voice guidance, rerouting or offline routes in this preview. Map tiles require internet.</Text>
 </>:null}<Text accessibilityLiveRegion="polite" style={s.body}>{message}</Text></View>
}
const s=StyleSheet.create({card:{backgroundColor:'#FFF',borderRadius:24,padding:20,borderWidth:1,borderColor:'#DCE3D5',gap:14},eyebrow:{fontSize:11,letterSpacing:1.5,fontWeight:'700',color:'#3E6E8E'},title:{fontSize:22,fontWeight:'700',color:'#233E28'},body:{fontSize:14,lineHeight:21,color:'#52614F'},notice:{fontSize:13,lineHeight:20,color:'#704A20',backgroundColor:'#FFF0DA',padding:12,borderRadius:12},map:{height:360,borderRadius:16,overflow:'hidden'},route:{fontSize:18,fontWeight:'600',color:'#233E28'},instructions:{gap:12,paddingTop:12,borderTopWidth:1,borderColor:'#DCE3D5'}})
