import { useEffect, useRef, useState } from 'react'
import { Modal, ScrollView, Text, TextInput, View } from 'react-native'
import { Action, Card, textStyles as t } from '../ui/Controls'
import { getCountyAnalysis, type CountyAnalysis } from '../../services/passport/countyAnalysis'
import {getCountyMapPage} from '../../services/passport/countyExploration'
import {trail as northern, route as loop} from './karura/catalog'
const trail={name:'Karura Northern Bike Track', county:'Nairobi', tags:'forest cycling route trail Gate C Kiambu Road River Café Cafe Waterfall Mau-Mau Caves Limuru KFS Main Gate starter loop',guide:'https://friendsofkarura.org/biking/',map:'https://friendsofkarura.org/forest-maps/'}
export function ExploreScreen({userId,onCounties,onCounty,onPrepare}:{onPrepare:()=>void;userId:string;onCounties:()=>void;onCounty:(county:CountyAnalysis,rows:CountyAnalysis[],at:string)=>void}){
 const bookmarkKey='@cyclebud/trails/v1/'+encodeURIComponent(userId)+'/karura-northern'
 const [saved,setSaved]=useState<boolean|null>(null),[savedOnly,filterSaved]=useState(false),[saveError,setSaveError]=useState(''),[writing,setWriting]=useState(false),[reload,setReload]=useState(0)
 const lock=useRef(false),mounted=useRef(false)
 useEffect(()=>{let active=true;mounted.current=true;setSaved(null);setSaveError('')
 const store=require('@react-native-async-storage/async-storage').default
 void store.getItem(bookmarkKey).then((v:string|null)=>{if(v!==null&&v!=='1')throw Error();if(active)setSaved(v==='1')}).catch(()=>{if(active)setSaveError('Could not read saved trails on this phone.')})
 return()=>{active=false;mounted.current=false}
 },[bookmarkKey,reload])
 async function toggleSaved(){if(saved===null||lock.current)return;lock.current=true;setWriting(true);setSaveError('')
 try{const store=require('@react-native-async-storage/async-storage').default
 if(saved)await store.removeItem(bookmarkKey);else await store.setItem(bookmarkKey,'1')
 if(mounted.current)setSaved(!saved)
 }catch{if(mounted.current)setSaveError('Change could not be saved on this phone.')}finally{lock.current=false;if(mounted.current)setWriting(false)}}
 const [rows,setRows]=useState<CountyAnalysis[]|null>(null),[error,setError]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState<'all'|'visited'|'new'>('all'),[retry,setRetry]=useState(0),[asOf,setAsOf]=useState('')
 const [reviews,showReviews]=useState(false);const Reviews=reviews?require("./DestinationReviews").DestinationReviews:null
 const [placesOpen,P]=useState(false);const Places=placesOpen||query.trim()?require('./Places').Places:null
 const [neighbor,setNeighbor]=useState<{code:string;anchor:string}|null>(null),[guide,setGuide]=useState(false)
 const [detail,setDetail]=useState<'north'|'loop'|null>(null)
 const closeDetail=()=>{setGuide(false);setDetail(null)}
 const Guide=guide?require('./karura/KaruraGuide').KaruraGuide:null
 useEffect(()=>{let alive=true;setRows(null);setError('');setNeighbor(null)
 void getCountyAnalysis(userId).then(data=>{if(alive){setRows(data);setAsOf(new Date().toISOString())
 const anchor=data.filter(r=>r.distanceKm>0).sort((a,b)=>b.distanceKm-a.distanceKm)[0]
 if(anchor&&data.some(r=>!r.visited)&&!data.some(r=>!r.visited&&r.distanceKm>0)){
 void getCountyMapPage(anchor.code).then(page=>{const codes=new Set(page.neighbors.map(n=>n.code));const candidate=data.find(r=>!r.visited&&codes.has(r.code));if(alive&&candidate)setNeighbor({code:candidate.code,anchor:anchor.name})}).catch(()=>{})
 }}}).catch(()=>{if(alive)setError('County totals could not be loaded. Check your connection and retry.')})
 return()=>{alive=false}
 },[userId,retry])
 const filtered=rows?.filter(row=>(filter==='all'||(filter==='visited'?row.visited:!row.visited))&&row.name.toLowerCase().includes(query.trim().toLowerCase()))
 const next=rows?.filter(r=>!r.visited&&r.distanceKm>0).sort((a,b)=>b.distanceKm-a.distanceKm||a.name.localeCompare(b.name))[0]??rows?.find(r=>r.code===neighbor?.code)
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={t.page}>
 <Text style={t.eyebrow}>EXPLORE KENYA</Text><Text style={t.title}>Where will you ride next?</Text>
 <TextInput accessibilityLabel="Search counties, trails and saved places" placeholder="Search counties, trails and saved places" value={query} onChangeText={setQuery} style={{backgroundColor:"white",color:"#1D231B",padding:16,borderWidth:1,borderRadius:12}}/>
 <Action secondary title="My destination submissions" onPress={()=>showReviews(true)}/>{Reviews&&<Modal visible onRequestClose={()=>showReviews(false)}><Reviews key={userId} owner={userId} onClose={()=>showReviews(false)}/></Modal>}
 <Action secondary title={placesOpen?'Hide my destinations':'My destinations · add or browse'} onPress={()=>P(!placesOpen)}/>{Places?<Places key={userId} owner={userId} query={query} onReview={()=>showReviews(true)}/>:null}
 <Text style={t.eyebrow}>DISCOVER ROUTES</Text>
 <Action secondary title={savedOnly?'Show all trails':'Saved trails'} onPress={()=>filterSaved(v=>!v)}/>
 {saveError?<><Text style={t.error}>{saveError}</Text>{saved===null?<Action title="Retry saved trails" onPress={()=>setReload(v=>v+1)}/>:null}</>:null}
 {(!savedOnly||saved===true)&&(`${trail.name} ${trail.county} ${trail.tags}`).toLowerCase().includes(query.trim().toLowerCase())?<Card><Text style={t.heading}>{trail.name}</Text><Text style={t.body}>Nairobi · 12 km forest bike track. Access from Gate C off Kiambu Road. Check the forest guide before setting out.</Text><Action title="Northern track details" onPress={()=>setDetail('north')}/>{!savedOnly?<Action secondary title="River Café loop details" onPress={()=>setDetail('loop')}/>:null}</Card>:<Text style={t.body}>{savedOnly&&saved===null?'Saved trails unavailable or loading.':savedOnly&&!saved?'No saved trails on this phone yet.':'No listed trails match this search.'}</Text>}

 {detail?<Modal visible onRequestClose={closeDetail} animationType="none"><ScrollView contentContainerStyle={t.page}><Action secondary title="Back to Explore" onPress={closeDetail}/><Text style={t.eyebrow}>{detail==='north'?'PUBLISHED TRAIL':'FIELD-SURVEY DRAFT'}</Text><Text accessibilityRole="header" style={t.title}>{detail==='north'?northern.name:loop.name}</Text>
 <Card><Text style={t.heading}>{detail==='north'?northern.distanceKm+' km · published length':'Distance not verified'}</Text><Text style={t.body}>{detail==='north'?'Access: Kiambu Road Gate C. Source: Friends of Karura Forest cycling guide. The exact track has not been plotted in Cycle Bud.':'Proposed start and finish: KFS Main Gate K via River Café. Gate A is an alternative. Bicycle entry and the return trail still need confirmation. Source: Cycle Bud survey proposal.'}</Text><Text style={t.body}>Elevation gain, surface and difficulty have not been verified.</Text></Card>
 {detail==='north'?<><Action secondary disabled={saved===null||writing} title={saved?'Remove from saved trails':'Save trail on this phone'} onPress={()=>void toggleSaved()}/>{saveError?<Text style={t.error}>{saveError}</Text>:null}<Text style={t.body}>Prepare a ride separately. This trail has no navigable track in Cycle Bud.</Text><Action title="Prepare Ride" onPress={()=>{closeDetail();onPrepare()}}/></>:null}
 <Text style={t.body}>The forest poster is available offline. It shows destinations; it does not provide turn-by-turn directions.</Text><Action title={guide?'Close forest guide':'Open forest trail map'} onPress={()=>setGuide(v=>!v)}/>{Guide?<Guide/>:null}</ScrollView></Modal>:null}
  {next&&!query.trim()?<Card><Text style={t.eyebrow}>DISCOVER A COUNTY</Text><Text style={t.heading}>{next.name}</Text><Text style={t.body}>{next.distanceKm>0?'Your synced rides already touch this county. Open its map to see where you have ridden.':'On the county map, this is a neighbor of '+neighbor?.anchor+', where you have logged the most distance.'}</Text><Action title={'Explore '+next.name} onPress={()=>onCounty(next,rows!,asOf)}/></Card>:null}
 <Card><Text style={t.eyebrow}>YOUR COUNTY PASSPORT</Text><Text style={t.heading}>{rows?.length ? rows.filter(r=>r.visited).length+' / '+rows.length+' counties visited' : rows ? 'No county data available' : error ? 'Progress unavailable' : 'Loading county progress…'}</Text>
 <Text style={t.body}>Passport qualification comes from your synchronized rides.</Text><Action title="Open County Passport" onPress={onCounties}/></Card>
 {error?<><Text accessibilityLiveRegion="polite" style={t.error}>{error}</Text><Action title="Retry" onPress={()=>setRetry(n=>n+1)}/></>:null}
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><Action title="All counties" secondary={filter!=='all'} onPress={()=>setFilter('all')}/><Action title="Visited" secondary={filter!=='visited'} onPress={()=>setFilter('visited')}/><Action title="Not yet qualified" secondary={filter!=='new'} onPress={()=>setFilter('new')}/></View>
 {filtered?.length===0?<Text style={t.body}>No counties match this selection.</Text>:null}
 {filtered?.map(row=><Card key={row.code}><Text style={t.heading}>{row.name}</Text><Text style={t.body}>{row.visited?'Passport visited':'Not yet qualified'} · {row.distanceKm.toFixed(2)} km · {row.rideCount} contributing rides</Text>{!row.visited?<Text style={t.body}>Record a ride in this county and sync it so Passport can assess it.</Text>:null}<Action secondary title={'View '+row.name+' map'} onPress={()=>onCounty(row,rows!,asOf)}/></Card>)}
 <Text style={t.body}>Completed cloud rides only. Cumulative distance includes repeat journeys. These totals are not unique road coverage.</Text>
 </ScrollView>
}
