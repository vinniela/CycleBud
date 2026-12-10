import {useEffect,useMemo,useRef,useState} from 'react'
import {Alert,Text,TextInput,View} from 'react-native'
import {WebView} from 'react-native-webview'
import {Action,Card,textStyles as t} from '../ui/Controls'
import {mapHtml} from '../navigationLab/mapHtml'
import {categories,listPlaces,changePlace,type Place} from './placeStore'
import {SuggestPlace} from './SuggestPlace'
const token=process.env.EXPO_PUBLIC_MAPBOX_TOKEN??''
export function Places({owner,query,onReview}:{owner:string;query:string;onReview:()=>void}){
 const [rows,setRows]=useState<Place[]|null>(null),[error,err]=useState(''),[edit,form]=useState(false),[name,N]=useState(''),[county,C]=useState(''),[lat,A]=useState(''),[lng,O]=useState(''),[category,K]=useState<Place['category']>('Café'),[map,M]=useState(false),[view,V]=useState<Place|null>(null),[retry,R]=useState(0),[busy,B]=useState(false)
 const lock=useRef(false),live=useRef(false)
 useEffect(()=>{live.current=true;let active=true;listPlaces(owner).then(v=>{if(active){setRows(v);err('')}}).catch(()=>{if(active)err('Saved places unavailable.')});return()=>{active=false;live.current=false}},[owner,retry])
 async function commit(p:Place,remove=false){if(lock.current)return;lock.current=true;B(true)
 try{const next=await changePlace(owner,p,remove);if(live.current){setRows(next);form(false);M(false);V(null);N('');C('');A('');O('');err('')}}catch(e){if(live.current)err(e instanceof Error?e.message:'Place could not be saved.')}finally{lock.current=false;if(live.current)B(false)}}
 const source=useMemo(()=>({html:(map||view)&&token.startsWith('pk.')?mapHtml(token,view?[view.lng,view.lat]:undefined):''}),[map,view])
 const filtered=rows?.filter(p=>(p.name+' '+p.category+' '+p.county).toLowerCase().includes(query.toLowerCase().trim()))
 return <Card><Text style={t.eyebrow}>PLACES TO RIDE</Text><Text style={t.heading}>My destinations</Text><Text style={t.body}>Save a stop for another ride. Places are private on this phone unless you explicitly send a pin for review.</Text>
 <Action secondary title={edit?'Close editor':'Add a place'} disabled={!rows||busy} onPress={()=>{form(!edit);V(null);M(false)}}/>
 {edit?<><TextInput accessibilityLabel="Place name" placeholder="Place name" maxLength={80} value={name} onChangeText={N}/><TextInput accessibilityLabel="County" placeholder="County" maxLength={60} value={county} onChangeText={C}/>
 <Text>Category: {category}</Text>{categories.map(k=><Action key={k} secondary={k!==category} title={k} onPress={()=>K(k)}/>)}
 <Text style={t.body}>Enter coordinates or open the online Mapbox map and tap a location.</Text>
 <TextInput accessibilityLabel="Latitude" placeholder="Latitude" value={lat} onChangeText={A}/><TextInput accessibilityLabel="Longitude" placeholder="Longitude" value={lng} onChangeText={O}/>
 {token.startsWith('pk.')?<Action secondary title={map?'Close pin map':'Drop a pin on map'} onPress={()=>M(!map)}/>:null}</>:null}
 {(map||view)&&source.html?<View style={{height:260}}><WebView source={source} originWhitelist={['*']} allowFileAccess={false} geolocationEnabled={false} onShouldStartLoadWithRequest={r=>r.url==='about:blank'} onMessage={e=>{try{const p=JSON.parse(e.nativeEvent.data).pin;if(edit&&Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)){A(String(p[1]));O(String(p[0]))}}catch{}}}/></View>:null}
 {edit?<Action title="Save private place" disabled={busy||!lat.trim()||!lng.trim()||!name.trim()||!county.trim()} onPress={()=>void commit({name:name.trim(),county:county.trim(),category,lat:Number(lat),lng:Number(lng)})}/>:null}
 {error?<Text style={t.error}>{error}</Text>:null}{error&&!rows?<Action title="Retry places" onPress={()=>R(n=>n+1)}/>:null}
 {filtered?.map(p=><View key={JSON.stringify([p.lat,p.lng,p.name])}><Text style={t.heading}>{p.name}</Text><Text>{p.category} · {p.county}</Text><Text>{p.lat}, {p.lng}</Text>{!edit&&token.startsWith('pk.')?<Action secondary title={view===p?'Close place map':'View '+p.name+' on Mapbox'} onPress={()=>V(view===p?null:p)}/>:null}<SuggestPlace owner={owner} place={p} onReview={onReview}/><Action secondary disabled={busy} title={'Remove '+p.name} onPress={()=>Alert.alert('Remove this saved place?',p.name,[{text:'Cancel'},{text:'Remove',onPress:()=>void commit(p,true)}])}/></View>)}
 </Card>
}
