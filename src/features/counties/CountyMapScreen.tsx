import { useEffect,useMemo,useRef,useState } from 'react'
import { BackHandler,Button,Linking,Platform,ScrollView,StatusBar,StyleSheet,Text,View } from 'react-native'
import { WebView } from 'react-native-webview'
import { getCountyMapPage,getRoadReferenceStatus,type CountyNeighbor,type CountyPath } from '../../services/passport/countyExploration'
import type { CountyAnalysis } from '../../services/passport/countyAnalysis'
import { countyLoadMessage,countySelectionMessage,roadReferenceMessage,type RoadReferenceStatus } from '../../domain/counties/explorationPresentation'
import { countyMapHtml } from '../maps/countyMapHtml'
export function CountyMapScreen({code,name,onClose,onSelectCounty,summary,summaryAsOf}:{code:string;name:string;onClose:()=>void;onSelectCounty?:(code:string,name:string)=>void;summary?:CountyAnalysis;summaryAsOf?:string}){
 const [boundary,setBoundary]=useState<unknown>(null),[paths,setPaths]=useState<CountyPath[]>([]),[cursor,setCursor]=useState<string|null>(null),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [neighbors,setNeighbors]=useState<CountyNeighbor[]>([]),[roadStatus,setRoadStatus]=useState<RoadReferenceStatus>('loading'),[loaded,setLoaded]=useState(false)
 const alive=useRef(true),lock=useRef(false),generation=useRef(0),roadGeneration=useRef(0)
 const load=async(reset=false)=>{
  if(lock.current)return
  lock.current=true;setBusy(true);setError('')
  const ticket=++generation.current
  if(reset){const roadTicket=++roadGeneration.current;setRoadStatus('loading');void getRoadReferenceStatus().then(result=>{if(alive.current&&roadTicket===roadGeneration.current)setRoadStatus(result)}).catch(()=>{if(alive.current&&roadTicket===roadGeneration.current)setRoadStatus('unavailable')})}
  try{
   let after=reset?undefined:cursor??undefined,first=true
   const seen=new Set<string>();if(after)seen.add(after)
   for(;;){
     const page=await getCountyMapPage(code,after)
     if(!alive.current||ticket!==generation.current)return
     const replace=reset&&first
     if(replace){setBoundary(page.boundary);setNeighbors(page.neighbors)}
     setPaths(old=>[...new Map((replace?page.paths:[...old,...page.paths]).map(p=>[p.id,p])).values()])
     setLoaded(true);setMore(page.more)
     if(!page.more){setCursor(page.cursor);break}
     if(!page.cursor||seen.has(page.cursor))throw Error('County map returned a repeated page. Loaded paths have been kept.')
     setCursor(page.cursor);seen.add(page.cursor);after=page.cursor;first=false
   }
  }catch(e){if(alive.current&&ticket===generation.current)setError(countyLoadMessage(e))}
  finally{if(alive.current&&ticket===generation.current){lock.current=false;setBusy(false)}}
 }
 useEffect(()=>{
  alive.current=true;lock.current=false;setBoundary(null);setPaths([]);setNeighbors([]);setCursor(null);setMore(false);setLoaded(false);void load(true)
  const b=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true})
  return()=>{alive.current=false;generation.current++;roadGeneration.current++;b.remove()}
 },[code])
 const source=useMemo(()=>({html:countyMapHtml(boundary,paths,neighbors)}),[boundary,paths,neighbors])
 const select=(neighbor:CountyNeighbor)=>{if(!busy&&onSelectCounty)onSelectCounty(neighbor.code,neighbor.name)}
 return <View style={s.page}><StatusBar barStyle="dark-content"/>
  <ScrollView style={s.headerScroll} contentContainerStyle={s.header}>
   <Text style={s.title}>{name}</Text>
   {summary?<View style={s.stats}>
    <View><Text style={s.value}>{summary.distanceKm.toFixed(2)} km</Text><Text style={s.note}>Cumulative riding distance</Text></View>
    <View><Text style={s.value}>{summary.rideCount}</Text><Text style={s.note}>Completed contributing rides</Text></View>
   </View>:<Text style={s.note}>County totals are available in the county list.</Text>}
   {summaryAsOf?<Text style={s.note}>Totals from county list · {summaryAsOf}. Return to the list to refresh totals.</Text>:null}
   <Text style={s.note}>{roadReferenceMessage(roadStatus)}</Text>
   {neighbors.length>0?<><Text style={s.label}>Explore neighboring counties</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.neighborRow}>
    {neighbors.map(n=><Button key={n.code} color="#176747" title={n.name} disabled={busy||!onSelectCounty} onPress={()=>select(n)}/>)}
   </ScrollView></>:loaded?<Text style={s.note}>No neighboring boundaries returned for this county.</Text>:null}
   <Text style={s.text}>{paths.length} ride contributions loaded{more?' · More available':loaded?' · No additional rides available':''}</Text>
   {loaded&&!paths.length?<Text style={s.note}>No qualifying recorded paths yet. Older routes and rides with unexplained gaps over 60 seconds are excluded; county mileage can still include those rides.</Text>:null}
   {error?<Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>:null}
   <View style={s.buttons}><Button color="#176747" title="Back to Counties" onPress={onClose}/><Button color="#176747" title={busy?'Loading…':'Refresh Map'} disabled={busy} onPress={()=>void load(true)}/></View>
   {more?<Button color="#176747" title="Load More Rides" disabled={busy} onPress={()=>void load()}/>:null}
  </ScrollView>
  {boundary?<WebView key={code} source={source} style={s.map} originWhitelist={['*']} javaScriptEnabled geolocationEnabled={false} allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false} mixedContentMode="never" setSupportMultipleWindows={false} userAgent="CycleBud/0.7.4 (ke.cyclebud.mobile; county-exploration)"
   onShouldStartLoadWithRequest={r=>{if(r.url==='about:blank'||r.url.startsWith('about:blank#'))return true;if(r.url==='https://www.openstreetmap.org/copyright')void Linking.openURL(r.url).catch(()=>setError('Could not open attribution.'));return false}}
   onMessage={e=>{if(e.nativeEvent.data==='error')setError('Map could not draw. Refresh or go back.');else {const n=countySelectionMessage(e.nativeEvent.data,neighbors);if(n)select(n)}}}
   onError={()=>setError('Map failed to load. Refresh or go back.')} onRenderProcessGone={()=>setError('Map display stopped. Refresh or go back.')}/>
   :<View style={s.empty}><Text>{busy?'Loading county boundary and recorded paths…':'County map unavailable. Connect and retry.'}</Text></View>}
  <Text style={s.footer}>Blue: selected county · Grey: neighbors · Green: qualifying ride traces, not verified explored roads. Loaded geography remains visible offline.</Text>
 </View>
}
const s=StyleSheet.create({page:{flex:1,backgroundColor:'#f3f7f4',paddingTop:Platform.OS==='android'?(StatusBar.currentHeight??24)+8:44,paddingBottom:20},headerScroll:{maxHeight:355,flexGrow:0},header:{padding:16,gap:9},title:{fontSize:27,fontWeight:'700',color:'#172922'},stats:{flexDirection:'row',justifyContent:'space-between',gap:12},value:{fontSize:23,fontWeight:'600',color:'#155b40'},label:{fontSize:14,fontWeight:'600',color:'#354f40'},neighborRow:{gap:8,paddingVertical:3},text:{color:'#354f40',fontSize:13,lineHeight:19},note:{color:'#52695c',fontSize:12,lineHeight:17},buttons:{flexDirection:'row',justifyContent:'space-between',gap:10},map:{flex:1,minHeight:160},empty:{flex:1,padding:24},error:{color:'#963b31',lineHeight:20},footer:{padding:10,fontSize:11,lineHeight:15,color:'#52695c'}})
