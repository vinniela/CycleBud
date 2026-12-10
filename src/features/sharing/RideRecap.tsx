import {useMemo,useRef,useState,useEffect} from 'react'
import {Image,Modal,ScrollView,Switch,Text,View} from 'react-native'
import {WebView} from 'react-native-webview'
import * as FileSystem from 'expo-file-system/legacy'
import * as Sharing from 'expo-sharing'
import type {LocalRide} from '../../domain/rides/types'
import {rideRecap,recapHtml} from '../../domain/rides/rideRecap'
import {loadRiderProfile} from '../../services/profile/riderProfile'
import {Action,textStyles as t} from '../ui/Controls'
export function RideRecap({ride,onClose}:{ride:LocalRide;onClose:()=>void}){
 const [route,setRoute]=useState(false),[showName,setShowName]=useState(false),[username,setUsername]=useState(''),[preview,setPreview]=useState({key:'',png:''}),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const lock=useRef(false),alive=useRef(false)
 useEffect(()=>{alive.current=true;void loadRiderProfile(ride.userId).then(p=>{if(alive.current)setUsername(p?.username??'')}).catch(()=>{});return()=>{alive.current=false}},[ride.userId])
 const data=useMemo(()=>rideRecap(ride,{route,username:showName?username:undefined}),[ride,route,showName,username])
 const key=JSON.stringify(data),source=useMemo(()=>({html:recapHtml(data,key)}),[key])
 const png=preview.key===key?preview.png:''
 const currentKey=useRef(key);currentKey.current=key
 useEffect(()=>{setPreview({key:'',png:''});setMessage('Generating private preview…')},[key])
 const share=async()=>{
  if(lock.current||!png)return;lock.current=true;setBusy(true)
  try{
   if(!await Sharing.isAvailableAsync())throw Error('Image sharing is unavailable on this device.')
   if(!FileSystem.cacheDirectory)throw Error('Local export storage is unavailable.')
   const file=FileSystem.cacheDirectory+'cyclebud-recap.png'
   await FileSystem.writeAsStringAsync(file,png.slice('data:image/png;base64,'.length),{encoding:FileSystem.EncodingType.Base64})
   await Sharing.shareAsync(file,{mimeType:'image/png',dialogTitle:'Share Cycle Bud recap'})
   if(alive.current)setMessage('Share sheet closed. Cycle Bud cannot confirm whether another app sent or saved the image.')
  }catch(e){if(alive.current)setMessage(e instanceof Error?e.message:'Could not share. Your ride is unchanged.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 return <Modal visible animationType="slide" onRequestClose={()=>{if(!lock.current)onClose()}}><ScrollView contentContainerStyle={t.page}>
 <Text style={t.title}>Your ride, your choice</Text><Text style={t.body}>Preview the exact image before sharing. No email, bicycle name or ride ID is included.</Text>
 <View><Text style={t.body}>Include route sketch</Text><Switch accessibilityLabel="Include route" value={route} disabled={busy} onValueChange={setRoute}/></View>
 {route?<Text style={t.body}>Points and connecting lines within 300 metres of either endpoint are hidden. Familiar shapes can still reveal places. For stronger privacy, use metrics only.</Text>:null}
 {username?<View><Text style={t.body}>Include @{username}</Text><Switch accessibilityLabel="Include username" value={showName} disabled={busy} onValueChange={setShowName}/></View>:null}
 <View style={{height:1,overflow:'hidden'}}><WebView key={key} source={source} javaScriptEnabled originWhitelist={['*']} allowFileAccess={false} mixedContentMode="never" onShouldStartLoadWithRequest={r=>r.url==='about:blank'} onError={()=>setMessage('Preview failed. Close and retry.')} onMessage={e=>{try{const v=JSON.parse(e.nativeEvent.data);if(v.id===currentKey.current&&typeof v.png==='string'&&v.png.startsWith('data:image/png;base64,')&&v.png.length<5000000){if(!alive.current)return;setPreview({key:v.id,png:v.png});setMessage('Preview ready.')}}catch{setMessage('Preview failed.')}}}/></View>
 {png?<Image accessibilityLabel="Exact recap export preview" source={{uri:png}} style={{width:'100%',aspectRatio:1080/1350,borderRadius:24}}/>:null}
 <Text accessibilityLiveRegion="polite" style={t.body}>{message}</Text><Action title={busy?'Opening share sheet…':'Share / save image…'} disabled={busy||!png} onPress={()=>void share()}/><Action secondary title="Back to analysis" disabled={busy} onPress={onClose}/>
 </ScrollView></Modal>
}
