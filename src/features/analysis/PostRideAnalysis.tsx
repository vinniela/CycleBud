import { RideAction as Button } from '../ride/RideAction'
import { RideRecap } from '../sharing/RideRecap'
import { exportRecordingReport } from '../../services/rides/exportRecordingReport'
import { summarizeChartBreaks } from '../../domain/rides/chartBreaks'
import { RideCounties } from './RideCounties'
import { countHighImpliedSpeedSegments } from '../../domain/rides/routeQuality'
import { elevationAnalysis } from '../../domain/rides/elevation'
import { elevationChartHtml } from './elevationChartHtml'
import { displayRoute } from '../../domain/rides/displayRoute'
import { speedMap } from '../../domain/rides/speedMap'
import { useEffect, useMemo, useState } from 'react'
import { BackHandler, Linking, Platform, StatusBar, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { WebView } from 'react-native-webview'
import type { LocalRide } from '../../domain/rides/types'
import { formatDuration, postRideAnalysis } from '../../domain/rides/postRideAnalysis'
import { recordedGaps, recordingCoverage } from '../../domain/rides/recordingDiagnostics'
import { prepareRoute } from '../../domain/rides/routeSegments'
import { buildRouteHtml } from '../maps/routeHtml'
import { buildSpeedChartHtml } from './speedChartHtml'
import { readDiagnosticJournal, type DiagnosticJournal } from '../../services/location/rideDiagnosticJournal'

export function PostRideAnalysis({ ride, busy, message, recordingError, verificationText, onSave, onSync, onVerify, onMap, onDiscard, onClose, closeLabel }: {
  ride: LocalRide; busy: boolean; message: string; recordingError: string | null; verificationText: string | null
  onDiscard: () => void; onSave: () => void; onSync: () => void; onVerify: () => void; onMap: () => void; onClose: () => void; closeLabel: string
}) {
  const analysis=useMemo(()=>postRideAnalysis(ride),[ride])
  const route=useMemo(()=>displayRoute(ride),[ride])
  const [recap,setRecap]=useState(false)
  const [learn,setLearn]=useState(false)
  const [speedMode,setSpeedMode]=useState(false)
  const [chartMode,setChartMode]=useState<'speed'|'elevation'>('speed')
  const heat=useMemo(()=>speedMap(ride),[ride])
  const elevation=useMemo(()=>elevationAnalysis(ride),[ride])
  const elevationSource=useMemo(()=>({html:elevationChartHtml(elevation.segments)}),[elevation])
  const gaps=useMemo(()=>recordedGaps(ride),[ride.points,ride.recordingBreaks])
  const mapSource=useMemo(()=>({html:buildRouteHtml(ride.points,ride.recordingBreaks,ride,speedMode)}),[ride,speedMode])
  const chartSource=useMemo(()=>({html:buildSpeedChartHtml(analysis.segments,analysis.durationSec)}),[analysis])
  const [details,setDetails]=useState(false),[mapStatus,setMapStatus]=useState(''),[chartError,setChartError]=useState(false),[shareError,setShareError]=useState('')
  const [journal,setJournal]=useState<DiagnosticJournal|null>(null)
  useEffect(()=>{let alive=true;void readDiagnosticJournal(ride.id).then(value=>{if(alive)setJournal(value)}).catch(()=>undefined);return()=>{alive=false}},[details,ride.id])
  const coverage=useMemo(()=>recordingCoverage(ride,journal),[ride,journal])
  useEffect(()=>{const handler=BackHandler.addEventListener('hardwareBackPress',()=>{if(!busy)onClose();return true});return ()=>handler.remove()},[onClose,busy])
  const unclassified=gaps.filter(g=>g.reason==='unclassified').length
  const highSpeedSegments=useMemo(()=>countHighImpliedSpeedSegments(ride),[ride.points,ride.recordingBreaks])
  const d=ride.recordingDiagnostics
  return <View style={styles.screen}><StatusBar barStyle="dark-content"/><ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>CYCLE BUD · RIDE ANALYSIS</Text>
    <Text style={styles.title}>{ride.title || 'Your ride'}</Text>
    <Text style={styles.muted}>{new Date(ride.startedAt ?? ride.createdAt).toLocaleString()}</Text>
    <Text style={styles.text}>{ride.bikeName ?? (ride.bikeId ? 'Linked bicycle' : 'No bicycle assigned')}</Text>
    <Text style={styles.muted}>{ride.lifecycle==='review' ? 'Recording ended · Save to history still needs confirmation' : `Saved on this phone · ${ride.syncState==='synced' ? 'Cloud synced' : ride.syncState==='failed' ? 'Sync failed' : 'Awaiting cloud sync'}`}</Text>
    {ride.restoration?.kind==='summary'?<Text style={styles.warning}>Restored route and summary only. Original speed, altitude and point timing details are unavailable on this phone.</Text>:ride.syncState==='synced'?<Text style={styles.muted}>{ride.detailsBackupAt?'Original point details backed up.':'Original point details are only on this phone. Use Ride History → Cloud Backup & Restore to preserve them.'}</Text>:null}
    <View style={styles.card}>
      <Text style={styles.heading}>Recorded route</Text>
      <Button color="#258565" title={speedMode?'Show Route':'Colour Route by Speed'} disabled={!speedMode&&!heat.edges.length} onPress={()=>setSpeedMode(v=>!v)}/>
      {speedMode?<Text style={styles.muted}>Blue 0 · Green {((heat.peak??0)/3).toFixed(1)} · Orange {((heat.peak??0)*2/3).toFixed(1)} · Red {(heat.peak??0).toFixed(1)} km/h. Grey: speed unavailable. Segment colours use adjacent GPS readings.</Text>:null}
      {route.coordinates.length ? <View style={styles.map}><WebView source={mapSource} style={styles.web} originWhitelist={['*']} javaScriptEnabled
        geolocationEnabled={false} allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false} mixedContentMode="never" setSupportMultipleWindows={false}
        userAgent="CycleBud/0.7.3 (ke.cyclebud.mobile; recorded-route-viewer)"
        onShouldStartLoadWithRequest={r=>{if(r.url==='about:blank'||r.url.startsWith('about:blank#'))return true;if(r.url==='https://www.openstreetmap.org/copyright')void Linking.openURL(r.url).catch(()=>setMapStatus('Could not open attribution.'));return false}}
        onMessage={e=>{if(e.nativeEvent.data==='error')setMapStatus('Preview unavailable. Open the full route map.')}}
        onError={()=>setMapStatus('Preview unavailable. Open the full route map.')} onRenderProcessGone={()=>setMapStatus('Preview stopped. Open the full route map.')} /></View> : <Text style={styles.text}>No route points available.</Text>}
      <Text style={styles.muted}>{speedMode?'Colours: GPS speed relative to this ride. Red is not a danger threshold.':'Green: recorded trace.'} Orange dashes: unknown path. Grey/purple markers: pause/restart boundaries. Street tiles need internet; the saved trace does not.</Text>
      {mapStatus ? <Text style={styles.warning}>{mapStatus}</Text> : null}
      {ride.lifecycle==='saved' ? <Button color="#258565" title="Open Full Route Map" onPress={onMap} /> : <Text style={styles.muted}>Save the ride to open the full route map.</Text>}
    </View>
    <View style={styles.hero}><Text style={styles.distance}>{ride.metrics.distanceKm.toFixed(2)} <Text style={styles.unit}>km</Text></Text><Text style={styles.text}>{ride.distanceMethod==='segments_v2' ? 'Recorded distance' : 'Legacy GPS distance'}</Text></View>
    <View style={styles.grid}>
      <Metric label="Elapsed time" value={formatDuration(ride.metrics.durationSec)} />
      <Metric label="Average speed" value={analysis.averageKmh===null ? '—' : analysis.averageKmh.toFixed(1)} unit="km/h" />
      <Metric label="Estimated gain" value={elevation.ascent==null ? "—" : String(elevation.ascent)} unit="m"/>
      <Metric label="Estimated loss" value={elevation.descent==null ? "—" : String(elevation.descent)} unit="m"/>
      <Metric label="Paused time" value={formatDuration(ride.metrics.pausedTimeSec)} />
      <Metric label="Filtered peak GPS speed" value={analysis.peak===null ? '—' : analysis.peak.toFixed(1)} unit="km/h" />
    </View>
    <Button title={learn?'Hide metric explanations':'Understand your numbers'} onPress={()=>setLearn(v=>!v)}/>
    {learn?<View style={styles.card}><Text style={styles.heading}>What your ride tells you</Text>
      <Text style={styles.text}>Elapsed is the whole session, including pauses. Average speed divides recorded distance by unpaused time; it is not moving speed. A traffic stop still counts unless you pause manually.</Text>
      <Text style={styles.text}>Gain adds eligible uphill changes; loss adds downhill changes. Both are smoothed GPS estimates. Altitude is your height at a point, not the amount climbed.</Text>
      <Text style={styles.text}>A broken chart means evidence is missing or excluded. We do not invent measurements to fill it. Blank readings mean unavailable, not zero.</Text>
    </View>:null}
    <Text style={styles.muted}>Average speed includes stops unless manually paused. Filtered peak GPS speed is an estimate from eligible readings. The stored maximum can differ.</Text>
    <Text accessibilityRole="header" style={styles.heading}>Recording quality</Text>
    {ride.restoration?.kind==='summary' ? <Text style={styles.muted}>Gap counts cannot be reconstructed without original recording details.</Text> : unclassified>0 ? <Text style={styles.warning}>Incomplete GPS coverage: {unclassified} gap(s) over 60 seconds. Distance and average speed may be inaccurate.</Text> : <Text style={styles.muted}>No recorded gaps over 60 seconds. This does not certify distance accuracy.</Text>}
    {ride.restoration?.kind!=='summary' && coverage.missingIntervals.length>0 ? <Text style={styles.warning}>{coverage.missingIntervals.length} interval(s) over 15s without saved GPS fixes, including checks at the start and end. Missing fixes are not proof of movement; distance may undercount if you were moving.{coverage.intervalEvidence!=='timestamped_recording_controls'?' Pause timing is incomplete for this ride.':''}</Text> : null}
    {ride.distanceMethod!=='segments_v2' ? <Text style={styles.warning}>Older distance calculation can include connections across gaps and pauses.</Text> : null}
    {highSpeedSegments > 0 ? <Text accessibilityRole="alert" style={styles.warning}>Review this route: {highSpeedSegments} segment(s) imply speeds over 120 km/h. This may be a GPS jump; recorded distance and average speed could be inaccurate. No points were removed.</Text> : null}
    <View style={styles.card}>
      <Text style={styles.heading}>{ride.lifecycle==='review' ? 'Save your ride' : 'Ride storage'}</Text>
      {ride.lifecycle==='review' ? <Text style={styles.muted}>Local finalization is not confirmed. Retry saving this same ride to history. Do not start a replacement ride or clear app storage.</Text> : null}
      {ride.lifecycle==='review' ? <Button color="#258565" disabled={busy} title={busy ? 'Saving / checking…' : 'Save Ride Locally'} onPress={onSave} /> : null}
      {ride.lifecycle==='saved' && ['pending','failed','syncing'].includes(ride.syncState) ? <Button color="#258565" disabled={busy} title={ride.syncState==='failed' || ride.syncState==='syncing' ? 'Retry Cloud Sync' : 'Sync Ride Now'} onPress={onSync} /> : null}
      {ride.syncState==='synced' ? <Button color="#258565" disabled={busy} title="Verify Backend Processing" onPress={onVerify} /> : null}
      {ride.syncError ? <Text style={styles.warning}>{ride.syncError}</Text> : null}
      <Text accessibilityLiveRegion="polite" style={styles.text}>{message==='Ready' ? 'Your recorded data is stored on this phone.' : message}</Text>
      {verificationText ? <Text style={styles.text}>{verificationText}</Text> : null}
    </View>
    <RideCounties ride={ride}/>
    {ride.lifecycle==='saved'?<Button color="#258565" title="Create ride recap" onPress={()=>setRecap(true)}/>:null}
    {recap?<RideRecap ride={ride} onClose={()=>setRecap(false)}/>:null}
    <View style={styles.grid}>
      <Button color="#258565" title={chartMode==='speed'?'Speed · selected':'Speed'} accessibilityLabel="Show speed chart" onPress={()=>{setChartError(false);setChartMode('speed')}} />
      <Button color="#258565" title={chartMode==='elevation'?'Elevation · selected':'Elevation'} accessibilityLabel="Show elevation chart" onPress={()=>{setChartError(false);setChartMode('elevation')}} />
    </View>
    {chartMode==='speed' ? <View style={styles.card}>
      <Text style={styles.heading}>GPS speed</Text>
      {analysis.eligible && !chartError ? <View style={styles.chart}><WebView source={chartSource} style={styles.web} originWhitelist={['*']} javaScriptEnabled={false} scrollEnabled={false}
        allowFileAccess={false} mixedContentMode="never" setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={r=>r.url==='about:blank'} onError={()=>setChartError(true)} onRenderProcessGone={()=>setChartError(true)} /></View> : <Text style={styles.text}>{chartError ? 'Chart could not load.' : 'No usable GPS speed readings for this ride.'}</Text>}
      {(analysis.peak ?? 0) > 0 ? <View style={styles.legend}>{[{color:'#59b8ff',fraction:0,label:'Low'},{color:'#6bdc8b',fraction:1/3,label:'Lower-mid'},{color:'#ffbd59',fraction:2/3,label:'Upper-mid'},{color:'#ff6868',fraction:1,label:'High'}].map(band => <View key={band.label} style={styles.legendItem}><View style={{height:4,backgroundColor:band.color,borderRadius:2}} /><Text style={styles.muted}>{band.label}</Text><Text style={styles.muted}>{((analysis.peak ?? 0)*band.fraction).toFixed(1)}</Text></View>)}</View> : null}
      <Text style={styles.muted}>Colour scale in km/h, relative to this ride. Red marks its highest speeds, not a danger threshold. Missing readings stay blank.</Text>
      <Text style={styles.text}>Peak accepted GPS reading: {analysis.peak===null ? '—' : `${analysis.peak.toFixed(1)} km/h`}</Text>
      <Text style={styles.muted}>{analysis.eligible} usable readings · {analysis.omitted} omitted. Zero speed is included. Missing/uncertain readings, pause/restart boundaries and intervals over 15 seconds break the chart.</Text>
      <Text style={styles.muted}>Readings require reported position accuracy of 30 m or better. GPS speed and peaks are estimates and may contain noise.</Text>
    </View> : <View style={styles.card}>
      <Text style={styles.heading}>Elevation · GPS estimate</Text>
      {elevation.used?<>
        <View style={styles.grid}>
          <Metric label="Estimated ascent" value={String(elevation.ascent)} unit="m"/>
          <Metric label="Estimated descent" value={String(elevation.descent)} unit="m"/>
          <Metric label="Lowest smoothed altitude" value={String(elevation.min)} unit="m"/>
          <Metric label="Highest smoothed altitude" value={String(elevation.max)} unit="m"/>
        </View>
        <View style={styles.chart}><WebView source={elevationSource} style={styles.web} originWhitelist={['*']} javaScriptEnabled={false} scrollEnabled={false} allowFileAccess={false} mixedContentMode="never" setSupportMultipleWindows={false} onShouldStartLoadWithRequest={r=>r.url==='about:blank'}/></View>
        <Text style={styles.muted}>{elevation.used} usable altitude readings · {elevation.omitted} omitted. {elevation.unknownAccuracy} readings lack reported vertical accuracy.</Text>
      </>:<Text style={styles.text}>Not enough usable altitude readings. Elevation is unavailable, not zero.</Text>}
      <Text style={styles.muted}>Smoothed phone GPS altitude. Small changes are filtered; pauses and gaps are not joined. Climbing estimates may overcount or undercount and need comparison with a known route. No terrain correction or barometer data is used.</Text>
    </View>}
    <Button color="#258565" title={details ? 'Hide Recording Details' : 'Recording Details'} onPress={()=>setDetails(v=>!v)} />
    {details ? <View style={styles.card}>
      <Text style={styles.heading}>Recording quality</Text><Text style={styles.text}>Unpaused time: {formatDuration(analysis.unpaused)}. Average speed = recorded distance ÷ unpaused time. Paused time counts manual pauses only.</Text><Text style={styles.text}>{ride.restoration?.sourcePointCount??ride.points.length} recorded GPS points · {unclassified} unclassified gaps over 60s</Text>
      <Text style={styles.muted}>{ride.distanceMethod==='segments_v2' ? 'Distance excludes pauses, restarts and gaps over 60 seconds.' : 'Legacy distance calculation.'} GPS drift can add distance.</Text>
      <Text style={styles.muted}>Speed chart breaks: {Object.entries(summarizeChartBreaks(analysis.breaks).counts).map(([reason,count])=>`${reason.replace(/_/g,' ')} (${count})`).join(', ') || 'none'}. Altitude chart breaks: {Object.entries(summarizeChartBreaks(elevation.breaks).counts).map(([reason,count])=>`${reason.replace(/_/g,' ')} (${count})`).join(', ') || 'none'}. Counts can overlap; exported report contains timestamps.</Text>
      {!ride.recordingBreaksComplete ? <Text style={styles.warning}>Older ride: short pause history is incomplete.</Text> : null}
      {d ? <Text style={styles.text}>Delivered / accepted: {d.delivered} / {d.accepted}{'\n'}Rejected: {d.beforeSession} before session, {d.invalid} invalid, {d.duplicateOrOlder} duplicate/older{'\n'}Largest newest-fix delay: {(d.maxNewestFixDelayMs/1000).toFixed(1)}s</Text> : <Text style={styles.muted}>Callback diagnostics unavailable for this older ride.</Text>}
      {recordingError ? <Text style={styles.warning}>{recordingError}</Text> : null}
      <Text style={styles.muted}>Reports include timestamps and ride ID, without route coordinates or account details.</Text>
      <Text style={styles.muted}>Weekend diagnostics include start/resume/pause timing, callback-to-save delays and leading/trailing missing fixes. Task registration does not prove a running native service.</Text>
      {journal?<Text style={styles.text}>Longest queue wait: {(journal.maxQueueWaitMs/1000).toFixed(2)}s · save: {(journal.maxSaveMs/1000).toFixed(2)}s{'\n'}Intervals over 15s without saved fixes: {coverage.missingIntervals.length} · {formatDuration(coverage.timeInMissingIntervalsSec)}.{coverage.intervalEvidence==='timestamped_recording_controls'?' Explicit pauses excluded.':' Pause timing incomplete; not a measure of unpaused data loss.'}{'\n'}Missing fixes can occur while stationary; this is not proof of movement or service failure.</Text>:null}
      <Button color="#258565" title="Share Recording Report" onPress={()=>{void exportRecordingReport(ride,recordingError).then(message=>Share.share({message})).catch(()=>setShareError('Could not open sharing. Try again.'))}} />
      {shareError ? <Text style={styles.warning}>{shareError}</Text> : null}
      <Text style={styles.muted}>Auto-pause is not enabled.</Text>
    </View> : null}
    {ride.lifecycle==='review' ? <Button color="#b94f43" disabled={busy} title="Discard Ride" onPress={onDiscard} /> : null}
    <Button color="#258565" disabled={busy} title={closeLabel} onPress={onClose} />
  </ScrollView></View>
}
function Metric({label,value,unit}:{label:string;value:string;unit?:string}) { return <View style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text style={styles.value}>{value}{unit ? <Text style={styles.metricUnit}> {unit}</Text> : null}</Text></View> }
const styles=StyleSheet.create({
 legend:{flexDirection:'row',flexWrap:'wrap',gap:8},legendItem:{flex:1,minWidth:55,gap:4},
 screen:{flex:1,backgroundColor:'#F6F7F2',paddingTop:Platform.OS==='android'?(StatusBar.currentHeight??24)+8:44},
 metricLabel:{color:'#52614F',fontSize:13,lineHeight:20},metricUnit:{fontSize:14,fontWeight:'400',color:'#52614F'},
 page:{flex:1,backgroundColor:'#F6F7F2'},content:{padding:20,paddingTop:12,paddingBottom:28,gap:16},
 eyebrow:{color:'#3F6B3B',fontSize:12,fontWeight:'700',letterSpacing:2},title:{color:'#233E28',fontSize:34,fontWeight:'700'},
 text:{color:'#233E28',fontSize:15,lineHeight:23},muted:{color:'#52614F',fontSize:13,lineHeight:20},
 hero:{padding:24,borderRadius:28,backgroundColor:'#E7EAE1'},distance:{color:'#233E28',fontSize:56,fontWeight:'700',fontVariant:['tabular-nums']},unit:{fontSize:24},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:12},metric:{flexGrow:1,flexBasis:'45%',backgroundColor:'#E7EAE1',padding:18,borderRadius:18,gap:10},value:{color:'#233E28',fontSize:26,fontWeight:'600',fontVariant:['tabular-nums']},
 card:{backgroundColor:'#FFF',borderWidth:1,borderColor:'#DCE3D5',padding:18,borderRadius:24,gap:14},heading:{color:'#233E28',fontSize:22,fontWeight:'700'},
 warning:{color:'#714318',backgroundColor:'#FFF0DA',borderRadius:12,padding:14,fontSize:14,lineHeight:22},
 map:{height:300,borderRadius:16,overflow:'hidden'},chart:{width:'100%',aspectRatio:640/230,borderRadius:12,overflow:'hidden'},web:{flex:1,backgroundColor:'#17281f'}
})
