import {useRef,useState,useMemo} from 'react'
import {Text,View} from 'react-native'
import {WebView} from 'react-native-webview'
import {leafletCss,leafletJs} from '../../maps/leafletBundle'
import {Action,textStyles as t} from '../../ui/Controls'
import {destinations,route,trail} from './catalog'
function posterHtml(){return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:"><style>${leafletCss}html,body,#map{height:100%;margin:0}</style><div id="map"></div><script>${leafletJs}</script><script>const m=L.map('map',{crs:L.CRS.Simple,minZoom:-4,maxZoom:3,attributionControl:false}),b=[[0,0],[942,1400]];L.imageOverlay('data:image/jpeg;base64,${require('./poster.json')}',b).addTo(m);m.fitBounds(b);const pts=${JSON.stringify(destinations)};for(const p of pts){const ll=[942-p.xy[1],p.xy[0]];L.circleMarker(ll,{radius:5,color:'#124860',fillColor:'white',fillOpacity:1}).bindTooltip(p.name).addTo(m)}window.focusPoi=id=>{const p=pts.find(x=>x.id===id);if(p)m.setView([942-p.xy[1],p.xy[0]],1);else m.fitBounds(b)};window.ReactNativeWebView.postMessage('ready');</script>`}
export function KaruraGuide(){
 const web=useRef<WebView>(null),[ready,setReady]=useState(false),[selected,setSelected]=useState(''),[error,setError]=useState(false)
 const source=useMemo(()=>({html:posterHtml()}),[])
 function focus(id:string){setSelected(id);web.current?.injectJavaScript('window.focusPoi?.('+JSON.stringify(id)+');true;')}
 return <View style={{gap:10}}><Text style={t.heading}>Karura field guide</Text><Text style={t.body}>Offline forest poster · FKF / KFS, version 7, May 2025. Pan or zoom. Pins mark places on the poster; they do not show your live position.</Text>
 <View style={{height:340}}><WebView ref={web} source={source} originWhitelist={['*']} geolocationEnabled={false} allowFileAccess={false} onShouldStartLoadWithRequest={r=>r.url==='about:blank'} onMessage={e=>setReady(e.nativeEvent.data==='ready')} onError={()=>setError(true)}/></View>
 {error?<Text style={t.error}>Poster unavailable. Destination details are listed below.</Text>:null}
 <Action secondary title="Fit whole forest" disabled={!ready} onPress={()=>focus('')}/>
 {destinations.map(p=><View key={p.id}><Action secondary title={p.name} onPress={()=>focus(p.id)}/>{selected===p.id?<Text style={t.body}>{p.detail}</Text>:null}</View>)}
 <Text style={t.heading}>{trail.name}</Text><Text style={t.body}>FKF describes a 12 km designated northern bike track accessible from Gate C. Its exact line is not plotted in this guide.</Text>
 <Text style={t.heading}>{route.name}</Text><Text style={t.body}>Survey proposal only: Gate K → River Café → Gate K. Gate A is an alternative if Gate K access cannot be confirmed. No return track, distance or elevation has been verified. A service road symbol alone does not establish cycling permission.</Text></View>
}
