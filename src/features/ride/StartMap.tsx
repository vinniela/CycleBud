import {useEffect,useState,useMemo} from 'react'
import {Image,Text,View} from 'react-native'
import * as Location from 'expo-location'
import {WebView} from 'react-native-webview'
import {mapHtml} from '../navigationLab/mapHtml'
import {validCoordinate,type Coordinate} from '../navigationLab/navigation'
import {Action,textStyles as t} from '../ui/Controls'
const token=process.env.EXPO_PUBLIC_MAPBOX_TOKEN??''
export function StartMap(){
 const [simple,setSimple]=useState(true)
 const [point,setPoint]=useState<Coordinate|null>(null),[message,setMessage]=useState('Checking location…'),[attempt,retry]=useState(0)
 useEffect(()=>{let live=true;setPoint(null);setMessage('Checking location…')
 const timer=setTimeout(()=>{if(live){live=false;setMessage('No recent position available. Try again outdoors.')}},15000)
 ;(async()=>{const p=await Location.requestForegroundPermissionsAsync();if(!live)return;if(!p.granted)throw Error('Allow foreground location to preview your position.')
 const fix=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});if(!live)return
 const coord:Coordinate=[fix.coords.longitude,fix.coords.latitude];const age=Date.now()-fix.timestamp
 if(!validCoordinate(coord)||!Number.isFinite(age)||age<0||age>15000)throw Error('No recent location fix. Try again.')
 setPoint(coord);setMessage('Position at '+new Date(fix.timestamp).toLocaleTimeString()+(fix.coords.accuracy!=null?' · estimated accuracy ±'+Math.round(fix.coords.accuracy)+' m':'')+'. This marker is a snapshot.')
 })().catch(e=>{if(live)setMessage(e instanceof Error?e.message:'Location unavailable.')}).finally(()=>clearTimeout(timer))
 return()=>{live=false;clearTimeout(timer)}
 },[attempt])
 const source=useMemo(()=>({html:point&&token.startsWith('pk.')?mapHtml(token,point):''}),[point])
 return <View><Text accessibilityLiveRegion="polite" style={t.body}>{message}</Text>{!token.startsWith('pk.')?<Text style={t.error}>Street map unavailable: preview build needs a public Mapbox token.</Text>:point&&simple?<Image accessibilityLabel="Street map with your checked position marked" resizeMode="contain" style={{height:220,width:'100%'}} source={{uri:'https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/pin-s+3e6e8e('+point.join(',')+')/'+point.join(',')+',14/560x360?access_token='+encodeURIComponent(token)}} onError={()=>setMessage('Location checked, but the street map image could not load. Check your connection or try the interactive map.')}/>:point?<WebView style={{height:240,flex:0}} source={source} originWhitelist={['*']} allowFileAccess={false} geolocationEnabled={false} mixedContentMode="never" onShouldStartLoadWithRequest={r=>r.url==='about:blank'} onMessage={()=>{}} onError={()=>setMessage('Map unavailable. Refresh to retry.')}/>:null}{point&&token.startsWith('pk.')?<Action secondary title={simple?'Open interactive map':'Use simple map'} onPress={()=>setSimple(v=>!v)}/>:null}<Action secondary title="Refresh start location" onPress={()=>retry(n=>n+1)}/></View>
}
