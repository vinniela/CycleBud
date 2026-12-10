import { useEffect, useRef, useState } from 'react'
import { AppState, useWindowDimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { Session } from '@supabase/supabase-js'
import type { LocalRide } from '../../domain/rides/types'
import { loadRiderPreferences, type RiderPreferences } from '../../services/garage/riderPreferences'
import { loadCachedBikes, type Bike } from '../../services/garage/garage'
import { listLocalRides } from '../../services/rides/localRideStore'
import { getSyncQueueSnapshot, subscribeToSyncQueue } from '../../services/rides/rideSync'
import { getCountyAnalysis } from '../../services/passport/countyAnalysis'
import { readBackgroundRide, recordingErrorMessage, subscribeToRideRecording } from '../../services/location/backgroundRideLocation'
import { Action, Card, LinkRow, textStyles as t } from '../ui/Controls'
import { RouteRibbon } from './RouteRibbon'
import { WeekChart } from './WeekChart'
import { loadRiderProfile } from '../../services/profile/riderProfile'
import { fieldWeek,compareWeeks } from './fieldWeek'
import { recordingHealth } from '../../domain/rides/recordingHealth'
import { calculateRideTiming } from '../../domain/rides/metrics'
import * as Network from 'expo-network'
import { palette as c } from '../ui/theme'

import {workshop,localDay} from "./workshop"
export function HomeScreen({ session, scrollMemory, onStartRide, onRecoverRide, onOpenHistory, onOpenGarage, onWorkshop, onOpenSettings, onChangeBike, onOpenCounties, onOpenSync }: {
  scrollMemory?:{y:number}; session: Session; onWorkshop?: (bike:Bike,id:string)=>void; onOpenCounties: () => void; onOpenGarage: () => void; onOpenHistory: () => void;
  onStartRide: (bike: Bike | null) => void; onOpenSettings: () => void;
  onChangeBike: () => void; onRecoverRide: (ride: LocalRide) => void; onOpenSync: () => void
}) {
  const scroll=useRef<ScrollView>(null),restoreOffset=useRef(scrollMemory?.y??0)
  const userId = session.user.id
  const {width,fontScale}=useWindowDimensions()
  const cardWidth=fontScale>1.25||width<350?width-32:(width-44)/2
  const [username,setUsername]=useState('')
  const [comparison,setComparison]=useState<number|null>(null)
  const [needsReview,setNeedsReview]=useState<LocalRide|null>(null)
  const [leaders,setLeaders]=useState<{name:string,km:number,visited:boolean}[]>([])
  useEffect(()=>{let live=true;void loadRiderProfile(userId).then(p=>{if(live)setUsername(p?.username??'')}).catch(()=>{});return()=>{live=false}},[userId])
  const [preferences, setPreferences] = useState<RiderPreferences | null>(null)
  const [primaryBike, setPrimaryBike] = useState<Bike | null>(null)
  const [task,setTask]=useState<{bike:string,id:string|null,text:string}|null>(null)
  const [recoverable, setRecoverable] = useState<LocalRide | null>(null)
  const [evidence,setEvidence]=useState<Awaited<ReturnType<typeof readBackgroundRide>>|null>(null)
  const [clock,setClock]=useState(Date.now())
  const [week,setWeek]=useState<ReturnType<typeof fieldWeek>|null>(null)
  const [internet,setInternet]=useState<boolean|null>(null)
  useEffect(()=>{let live=true,revision=0
    const onNet=(v:Network.NetworkState)=>{if(live)setInternet(v.isConnected===false?false:v.isInternetReachable??null)}
    const sub=Network.addNetworkStateListener(v=>{revision++;onNet(v)})
    void Network.getNetworkStateAsync().then(v=>{if(!revision)onNet(v)}).catch(()=>{})
    return()=>{live=false;sub.remove()}
  },[])
  useEffect(()=>{if(recoverable?.lifecycle!=='active')return
    const timer=setInterval(()=>{if(AppState.currentState==='active')setClock(Date.now())},1000)
    return()=>clearInterval(timer)
  },[recoverable?.lifecycle])
  const [recent, setRecent] = useState<LocalRide[]>([])
  const [pending, setPending] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  const [stamps,setStamps]=useState<boolean[]>([])
  const [passport, setPassport] = useState('Loading your county progress…')
  const [message, setMessage] = useState('')
  const [queue, setQueue] = useState(getSyncQueueSnapshot(userId))
  const [refreshKey, setRefreshKey] = useState(0)
  const alive = useRef(false), sequence = useRef(0)
  const currentRide = useRef<LocalRide | null>(null)
  useEffect(() => {
    alive.current = true
    const refresh = async () => {
      const ticket = ++sequence.current
      try {
        const rides=await listLocalRides()
        if(!alive.current || ticket!==sequence.current)return
        const sorted=rides.filter(r=>r.userId===userId).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
        const recovery=sorted.find(r=>['active','paused','ending','review'].includes(r.lifecycle))??null
        currentRide.current=recovery;setRecoverable(recovery);setEvidence(null)
        const saved=Array.from(new Map(sorted.filter(r=>r.lifecycle==='saved').reverse().map(r=>[r.id,r])).values())
          .sort((a,b)=>Date.parse(b.startedAt??b.createdAt)-Date.parse(a.startedAt??a.createdAt)||a.id.localeCompare(b.id))
        setPending(saved.filter(r=>r.syncState!=='synced'&&!r.bulkRetryPaused&&r.points.length>=2).length)
        setNeedsReview(saved.find(r=>r.syncState!=='synced'&&(r.bulkRetryPaused||r.points.length<2))??null)
        setRecent(saved.slice(0,4));setWeek(fieldWeek(saved,userId));setComparison(compareWeeks(saved,userId));setClock(Date.now());setMessage('')
        setReady(true)

        // An unavailable Garage cache must never hide an unfinished ride.
        if (!recovery) {
          const [p,bikes]=await Promise.all([loadRiderPreferences(userId),loadCachedBikes(userId)]).catch(()=>[null,[]] as const)
          if(!alive.current || ticket!==sequence.current)return
          const bike=bikes.find(b=>b.id===p?.primaryBikeId&&!b.retired_at)??null
          setPreferences(p);setPrimaryBike(bike);setTask(null)
          if(bike) void (async()=>{
            try{const api:typeof import('../../services/garage/maintenance')=require('../../services/garage/maintenance')
              const rows=await api.listMaintenance(userId,bike.id)
              if(alive.current&&ticket===sequence.current)setTask({bike:bike.id,...workshop(rows,bike.id,localDay(new Date()))})
            }catch{if(alive.current&&ticket===sequence.current)setTask({bike:bike.id,id:null,text:'Maintenance unavailable. Open Garage to retry.'})}
          })()
        }
        if (recovery?.lifecycle === 'active') {
          const state = await readBackgroundRide(recovery).catch(()=>null)
          if (alive.current && ticket === sequence.current) setEvidence(state)
        }
      } catch (error) { if (alive.current && ticket===sequence.current) { setReady(false);setRecoverable(null);currentRide.current=null;setEvidence(null);setMessage(recordingErrorMessage(error)) } }
    }
    let passSeq=0
    const refreshPassport = async () => {
      const version=++passSeq,valid=()=>live&&alive.current&&passSeq===version
      const key='@cyclebud/home-passport/v1/'+userId
      type Snapshot={at:string,stamps:boolean[],leaders:{name:string,km:number,visited:boolean}[]}
      const show=(v:Snapshot,cached:boolean)=>{
        if(!valid())return
        setStamps(v.stamps);setLeaders(v.leaders)
        setPassport(v.stamps.filter(Boolean).length+' of 47 counties unlocked'+(cached?' · Updated '+new Date(v.at).toLocaleString():''))
      }
      try{
        const rows=await getCountyAnalysis(userId)
        if(!valid())return
        if(rows.length!==47)throw Error('Incomplete county data')
        const snapshot={at:new Date().toISOString(),stamps:rows.map(r=>r.visited),leaders:rows.filter(r=>r.distanceKm>0).sort((a,b)=>b.distanceKm-a.distanceKm||a.name.localeCompare(b.name)).slice(0,3).map(r=>({name:r.name,km:r.distanceKm,visited:r.visited}))}
        show(snapshot,false)
        try{await require('@react-native-async-storage/async-storage').default.setItem(key,JSON.stringify(snapshot))}catch{}
      }catch{
        try{
          const v=JSON.parse(await require('@react-native-async-storage/async-storage').default.getItem(key))
          if(!v||!Array.isArray(v.stamps)||v.stamps.length!==47||!v.stamps.every((s:unknown)=>typeof s==='boolean')||!Array.isArray(v.leaders)||!Number.isFinite(Date.parse(v.at))||!v.leaders.every((r:Snapshot['leaders'][number])=>r&&typeof r.name==='string'&&Number.isFinite(r.km)&&typeof r.visited==='boolean'))throw Error()
          show(v,true)
        }catch{if(valid()){setLeaders([]);setStamps([]);setPassport('County progress unavailable. Open your passport to retry online.')}}
      }
    }
    let live=true
    void refresh(); refreshPassport()
    const app = AppState.addEventListener('change', state => { if (state === 'active') { void refresh(); refreshPassport() } })
    let pendingRead=false, dirty=false
    const offRecording = subscribeToRideRecording(() => {
      const seed = currentRide.current
      if(!seed){void refresh();return}
      if(pendingRead){dirty=true;return}
      pendingRead=true
      void (async()=>{try{do{
        dirty=false;const state=await readBackgroundRide(seed)
        if(!live || currentRide.current?.id!==seed.id)return
        if(state.ride.lifecycle==='saved'){await refresh();return}
        currentRide.current=state.ride;setRecoverable(state.ride);setEvidence(state);setClock(Date.now())
      }while(dirty)}catch(error){if(live){setEvidence(null);setMessage(recordingErrorMessage(error))}}finally{pendingRead=false}})()
    })
    const offSync = subscribeToSyncQueue(() => {
      const next = getSyncQueueSnapshot(userId)
      if (alive.current) { setQueue(next); if (!next.busy) { void refresh(); refreshPassport() } }
    })
    return () => { live=false; alive.current = false; sequence.current++; app.remove(); offRecording(); offSync() }
  }, [userId, refreshKey])
  const live=recoverable?.lifecycle==='active',paused=recoverable?.lifecycle==='paused'
  const health=live && recoverable && evidence && evidence.ride.id===recoverable.id?recordingHealth(recoverable,evidence.registered,evidence.acceptAfter,clock,{servicesEnabled:evidence.servicesEnabled,permissionGranted:evidence.permissionGranted,serviceRunning:evidence.serviceRunning,error:evidence.error,recovering:evidence.recovering}):null
  const last=recoverable?.points.at(-1),age=last && Number.isFinite(last.timestamp) && last.timestamp>=(evidence?.acceptAfter??0) && clock>=last.timestamp?Math.floor((clock-last.timestamp)/1000):null
  const timing=recoverable?calculateRideTiming(recoverable,new Date(clock).toISOString()).durationSec:null
  const internetText=internet===false?'Internet offline':internet===true?'Internet online':'Internet unconfirmed'
  const date=new Date(clock)
  return <ScrollView ref={scroll} onScrollBeginDrag={()=>{restoreOffset.current=0}} onScroll={e=>{if(scrollMemory&&!restoreOffset.current)scrollMemory.y=e.nativeEvent.contentOffset.y}} scrollEventThrottle={64} onContentSizeChange={()=>{if(ready&&restoreOffset.current){scroll.current?.scrollTo({y:restoreOffset.current,animated:false});restoreOffset.current=0}}} contentContainerStyle={[t.page,styles.page]}>
    <View style={styles.mast}><Text style={styles.kicker}>CYCLE BUD   /   FIELD EDITION</Text><Text style={styles.date}>{date.toLocaleDateString('en-GB',{day:'2-digit',month:'short'}).toUpperCase()}</Text></View>
    <Text style={t.heading}>{date.getHours()<12 ? "Good morning" : date.getHours()<18 ? "Good afternoon" : "Good evening"}{username ? ", "+username : ""}.</Text>
    {recoverable ? <View style={[styles.hero,paused&&styles.pause,health?.warning&&styles.alertHero]}>
      <Text style={styles.onDarkTag}>RIDE COCKPIT   /   {paused?'MANUAL PAUSE':live?'LIVE SESSION':'RIDE REVIEW'}</Text>
      <Text accessibilityRole="header" style={styles.heroTitle}>{paused?'Ride paused.':live?health?.warning?'Recording needs attention.':'Ride in progress.':'Unfinished ride found.'}</Text>
      <Text style={styles.lightBody}>{recoverable.bikeName??'No bicycle'}</Text>
      <Text style={styles.liveNumber}>{recoverable.metrics.distanceKm.toFixed(2)} <Text style={styles.unit}>km saved</Text></Text>
      <Text style={styles.lightBody}>{Number.isFinite(timing)?Math.floor(timing!/60)+' min elapsed · ':''}{recoverable.points.length} saved points</Text>
      {live?<View style={styles.evidence}><Text style={styles.onDarkTag}>GPS   /   {age===null?'NO CONFIRMED FIX':age+'s SINCE FIX'}</Text><Text style={styles.lightBody}>{health?.text??'GPS health not confirmed.'}</Text><Text style={styles.lightBody}>Accuracy: {last?.accuracyM!=null?('±'+Math.round(last.accuracyM)+' m'):'unknown'} · {evidence?.error?'Recorder reported a problem':last?'Local checkpoint available':'Awaiting saved point'}</Text></View>:null}
      <Text style={styles.lightBody}>{internetText} · {recoverable.lifecycle==='review'?'Awaiting review':'Cloud backup after save'}</Text>
      <Action light title={paused?'Return to paused ride':!live?'Review interrupted ride':health?.warning?'Check current ride':'Return to Ride'} onPress={()=>onRecoverRide(recoverable)} />
      
    </View> : <View style={styles.hero}>
      <Text style={styles.onDarkTag}>RIDE COCKPIT   /   {ready?'STANDBY':message?'LOCAL SESSION':'CHECKING LOCAL SESSION'}</Text>
      <Text accessibilityRole="header" style={styles.heroTitle}>{ready?'Make today a ride.':message?'Ride status unavailable':'Finding your ride…'}</Text>
      
      <Text style={styles.onDarkTag}>BICYCLE</Text>
      <View style={styles.sectionRow}>
      <Text style={styles.bikeName}>{primaryBike?[primaryBike.name,primaryBike.type].filter(Boolean).join(' · '):preferences?'No bicycle':'Bicycle not confirmed'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Change bicycle" disabled={!ready} onPress={onChangeBike} style={styles.change}><Text style={styles.changeText}>Change</Text></Pressable></View>
      <Pressable accessibilityRole="button" accessibilityLabel={ready?'Prepare Ride':'Preparing your ride…'} accessibilityState={{disabled:!ready}} disabled={!ready} onPress={()=>onStartRide(primaryBike)} style={({pressed})=>[styles.start,{opacity:!ready ? 0.5 : pressed ? 0.78 : 1}]}><Text style={styles.startText}>{ready?'Prepare Ride':'Checking local rides…'}</Text><Text accessible={false} style={styles.startArrow}>→</Text></Pressable>

    </View>}
    {message ? <><Text accessibilityLiveRegion="polite" style={t.error}>{message}</Text><Action secondary title="Retry Local Checks" onPress={() => { setMessage(''); setRefreshKey(value => value + 1) }} /></> : null}
    {week?<WeekChart week={week} today={(date.getDay()+6)%7} comparison={comparison}/>:<Text>{message?'Ride history unavailable.':'Loading your week…'}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel="Open My Passport" onPress={onOpenCounties} style={styles.passport}>
      <View style={styles.passTitle}><Text style={styles.passLabel}>COUNTY PASSPORT</Text><Text style={styles.seal}>KE</Text></View>
      <Text style={styles.passHead}>Map your trail</Text><Text style={styles.passBody}>{passport}</Text><View accessible accessibilityLabel={passport} style={styles.stamps}>{stamps.map((visited,i)=><View key={i} style={[styles.stamp,visited&&styles.unlocked]}/>)}</View><View>{leaders.map(r=><Text key={r.name} style={styles.passBody}>{r.name} · {r.km.toFixed(1)} km{r.visited?'':' · In progress'}</Text>)}</View>
      {passport.startsWith('0 of')&&!leaders.length&&<Text>{pending?'County progress follows ride sync and processing.':'Your first county starts with a ride.'}</Text>}<Text style={styles.passLink}>Open My Passport  →</Text>
    </Pressable>
    <View style={styles.sectionRow}><Text style={t.heading}>Recent rides</Text><Pressable accessibilityRole="button" onPress={onOpenHistory} style={styles.smallLink}><Text style={styles.linkText}>View history ›</Text></Pressable></View>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
    {recent.map(ride=><Pressable key={ride.id} accessibilityRole="button" accessibilityLabel={'Open ride '+(ride.title||new Date(ride.startedAt??ride.createdAt).toLocaleDateString())} onPress={()=>onRecoverRide(ride)} style={[styles.recent,{width:cardWidth}]}>
      <Text style={t.body}>{new Date(ride.startedAt??ride.createdAt).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</Text>
      <Text style={styles.distance}>{Number.isFinite(ride.metrics.distanceKm)&&ride.metrics.distanceKm>=0?ride.metrics.distanceKm.toFixed(2)+' km':'Distance unavailable'}</Text>
      <Text>{ride.bikeName??'No bicycle'}</Text><RouteRibbon ride={ride} small/>
      <Text style={styles.linkText}>{ride.syncState==='synced'?'Synced':ride.syncState==='syncing'?'Syncing':ride.syncState==='failed'||ride.points.length<2||ride.bulkRetryPaused?'Sync needs attention':'Saved on phone'}</Text>
    </Pressable>)}</View>
    {!recent.length&&<Text>{ready?'Your saved rides will appear here.':message?'Ride history unavailable.':'Checking saved rides…'}</Text>}
    {(pending??0)>0 || queue.busy ? <Card>
      <Text style={t.heading}>{queue.busy ? 'Backing up your rides' : 'Keep your rides backed up'}</Text>
      <Text style={t.body}>{queue.busy ? queue.synced + ' synced · ' + queue.failed + ' failed · ' + queue.remaining + ' waiting'
        : pending === null ? 'Checking rides saved on this phone…' : pending + (pending===1?' ride saved':' rides saved')+' on this phone. '+(internet===false?'Connect to back up.':'Ready to back up.')}</Text>
      <Action secondary title={queue.busy ? 'View Sync Progress' : internet===false?'View saved rides':'Sync Rides'} onPress={onOpenSync} />
    </Card> : null}
    {needsReview&&<LinkRow title="Review ride" detail={needsReview.points.length<2?'Too few GPS points for backup. Saved on this phone.':'Automatic retries paused. Saved on this phone.'} onPress={()=>onRecoverRide(needsReview)}/>}
    {primaryBike&&task?.bike===primaryBike.id&&task.id&&<><Text style={t.heading}>Cycling updates</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={primaryBike&&task?.bike===primaryBike.id&&task.id?'Open maintenance: '+task.text:'My Garage'} onPress={()=>{if(primaryBike&&task?.bike===primaryBike.id&&task.id&&onWorkshop)onWorkshop(primaryBike,task.id);else onOpenGarage()}} style={styles.garage}><View style={styles.gear} accessible={false}><View style={styles.hub}/></View><View style={{flex:1}}><Text style={styles.garageTag}>GARAGE   /   MAINTENANCE</Text><Text style={styles.garageName}>{primaryBike?.name??'My Garage'}</Text><Text style={styles.garageBody}>{primaryBike?(task?.bike===primaryBike.id?task.text:"Checking maintenance…"):"Bicycles & maintenance"}  →</Text></View></Pressable>
    </>}
  </ScrollView>
}
const styles = StyleSheet.create({
  page:{padding:16,gap:24},
  start:{minHeight:50,flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:16,borderRadius:12,backgroundColor:'#F6F7F2'},startText:{color:'#263326',fontSize:18,fontWeight:'800',flexShrink:1},startArrow:{fontSize:26,color:'#263326'},
  garage:{flexDirection:'row',alignItems:'center',gap:16,padding:16,borderRadius:16,backgroundColor:'#dce9ed'},
  gear:{width:48,height:48,borderWidth:4,borderRadius:24,borderColor:'#3e6e8e',alignItems:'center',justifyContent:'center'},hub:{width:23,height:23,borderWidth:2,borderRadius:12,borderColor:'#3e6e8e'},
  garageTag:{color:'#31536b',fontSize:11,fontWeight:'800',letterSpacing:1.2},garageName:{fontSize:21,color:'#233f50',fontWeight:'700'},garageBody:{color:'#345367',fontSize:14},
  mast:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:8},
  kicker:{flexShrink:1,maxWidth:'100%',color:c.green,fontSize:11,letterSpacing:1.2,fontWeight:'800'},date:{color:c.muted,fontFamily:'monospace',fontSize:12},
  hero:{backgroundColor:'#173426',borderRadius:23,padding:18,gap:9},pause:{backgroundColor:'#304e60'},alertHero:{backgroundColor:'#583827'},
  onDarkTag:{color:'#d3ddb8',fontSize:11,fontWeight:'700',letterSpacing:1.2},
  heroTitle:{fontSize:36,lineHeight:41,color:'#fff6d9',fontWeight:'800',letterSpacing:-1.3},art:{width:'100%',height:108,borderRadius:10},
  bikeName:{color:c.white,fontSize:16,fontWeight:'600'},liveNumber:{fontSize:42,fontWeight:'800',color:'#fff6d9'},unit:{fontSize:16},
  evidence:{borderTopWidth:1,borderColor:'#8c9980',paddingTop:10,gap:4},
  week:{padding:16,borderColor:c.line,borderWidth:1,borderRadius:16,gap:5,backgroundColor:'#fafaf4'},
  weekNumber:{color:c.ink,fontSize:26,fontWeight:'800',letterSpacing:-0.7},weekBars:{flexDirection:'row',height:54,gap:6},
  day:{flex:1,justifyContent:'flex-end',gap:4},stem:{borderRadius:2},dayName:{fontFamily:'monospace',fontSize:11,color:c.muted},
  passport:{padding:17,gap:3,backgroundColor:'#ede5d4',borderRadius:14,borderWidth:1,borderColor:'#cebea3'},
  stamps:{flexDirection:'row',gap:3,flexWrap:'wrap'}, stamp:{width:7,height:7,borderRadius:2,backgroundColor:'#d0c1aa'},unlocked:{backgroundColor:'#3F6B3B'},
  passTitle:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},passLabel:{flexShrink:1,color:'#664c31',fontWeight:'800',fontSize:11,letterSpacing:1.2},
  seal:{borderWidth:1,borderRadius:18,borderColor:'#8a7052',padding:6,color:'#664c31',fontFamily:'monospace',fontSize:12},
  passHead:{fontSize:23,color:'#3d3928',fontWeight:'800'},passBody:{color:'#544c3c',fontSize:15},passLink:{color:'#52432b',fontWeight:'700',marginTop:6},
  intro: { gap: 7 }, lightHeading: { color: c.white, fontSize: 24, lineHeight: 30, fontWeight: '700' },
  lightBody: { color: '#E4EEDC', fontSize: 15, lineHeight: 23 }, checkbox: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48 },
  check: { color: c.white, fontSize: 22 }, change: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  changeText: { color: c.white, fontSize: 14, fontWeight: '600' }, sectionRow: { flexDirection: 'row', flexWrap:'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  smallLink: { padding: 10, minHeight: 48, justifyContent: 'center' }, linkText: { color: c.green, fontWeight: '700', fontSize: 14 },
  recent: { gap: 8,padding:12,borderRadius:16,backgroundColor:'#fff' }, distance: { color: c.ink, fontSize: 24, fontWeight: '700' }
})

