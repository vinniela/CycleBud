import { RideAction as Button } from './RideAction'
import { RideCockpit } from './RideCockpit'
import { isRideDiscarded } from '../../services/rides/localRideStore'
import { RideCompletion } from './RideCompletion'
import { NavigationPanel } from '../navigationLab/NavigationPanel'
import { exportRecordingReport } from '../../services/rides/exportRecordingReport'
import { postRideAnalysis } from '../../domain/rides/postRideAnalysis'
import { elevationAnalysis } from '../../domain/rides/elevation'
import { formatDuration } from '../../domain/rides/postRideAnalysis'
import { PostRideAnalysis } from '../analysis/PostRideAnalysis'
import { RideReadyView } from './RideReadyView'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, BackHandler, Linking, Platform, StatusBar, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import type { Session } from '@supabase/supabase-js'
import { RouteMapScreen } from '../maps/RouteMapScreen'
import { prepareRoute } from '../../domain/rides/routeSegments'
import { calculateRideTiming, continuousDistanceKm } from '../../domain/rides/metrics'
import { createLocalRide } from '../../domain/rides/factory'
import type { LocalRide } from '../../domain/rides/types'
import {
  requestBackgroundRidePermission, startBackgroundRide, pauseBackgroundRide,
  endBackgroundRide, saveBackgroundRide, readBackgroundRide, discardBackgroundRide,
  subscribeToRideRecording, recordingErrorMessage, reconcileBackgroundRide, reconcilePausedReminder, markRideInterruption
} from '../../services/location/backgroundRideLocation'
import { syncRide } from '../../services/rides/rideSync'
import { verifySyncedRide, type RideRemoteVerification } from '../../services/rides/rideVerification'

import { recordedGaps } from '../../domain/rides/recordingDiagnostics'
import { liveSpeed } from '../../domain/rides/liveSpeed'
import { recordingHealth } from '../../domain/rides/recordingHealth'
import { notificationAccess, readRecordingReadiness, type RecordingReadiness } from '../../services/location/recordingReadiness'


function km(value: number) {
  return value.toFixed(2)
}

function countyVerificationText(verification: RideRemoteVerification): string {
  if (!verification.exists) return 'Remote ride not found'
  if (!verification.geometryPresent) return `Remote ride found • geometry not confirmed (${verification.geometryPointCount} points)`
  if (verification.countyCoverage.length === 0) return `Route stored • ${verification.geometryPointCount} points • no county coverage yet`
  const counties = verification.countyCoverage
    .map(row => `${row.county_name ?? row.county_code ?? 'County'} ${km(row.ride_km_in_county ?? 0)} km`)
    .join(' • ')
  return `Route stored • ${verification.geometryPointCount} points • ${counties}`
}

export function RideScreen({
  session,
  initialRide,
  onClose,
  onOpenSettings,
  onChooseBike,
  closeLabel = 'Back to Home'
}: {
  session: Session
  onOpenSettings?: (ride: LocalRide) => void
  onChooseBike?: (ride: LocalRide) => void
  initialRide?: LocalRide | null
  closeLabel?: string
  onClose: () => void
}) {
  const seed = useMemo(
    () => initialRide ?? createLocalRide({ userId: session.user.id }),
    [initialRide, session.user.id]
  )
  const [ride, setRide] = useState(seed)
  const [message, setMessage] = useState('Ready')
  const [verification, setVerification] = useState<RideRemoteVerification | null>(null)
  const [cleanupPending,setCleanupPending]=useState(false)
  const [showMap, setShowMap] = useState(false)
  const [showDiagnostics, setShowDiagnostics] = useState(false)
  const [busy, setBusy] = useState(false)
  const [completion,setCompletion]=useState<'ending'|'saving'|null>(null)
  const busyRef = useRef(false)
  const mountedRef = useRef(false)
  const [monitoring, setMonitoring] = useState<{phase:string;lastReceivedAt:number|null;registered:boolean}|null>(null)
  const [serviceRunning,setServiceRunning]=useState<boolean|null>(null)
  const [recovering,setRecovering] = useState(false)
  const [registered, setRegistered] = useState(false)
  const [checks, setChecks] = useState<{ servicesEnabled: boolean | null; permissionGranted: boolean | null }>({servicesEnabled:null,permissionGranted:null})
  const [acceptAfter, setAcceptAfter] = useState<number | null>(null)
  const [readiness, setReadiness] = useState<RecordingReadiness | null>(null)
  const [setupError, setSetupError] = useState('')
  const [recordingError, setRecordingError] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())

  const refresh = async () => {
    const current = await readBackgroundRide(seed)
    if (!mountedRef.current) return
    setRide(current.ride)
    setRegistered(current.registered); setRecovering(current.recovering); setServiceRunning(current.serviceRunning)
    setMonitoring(current.monitoring)
    setChecks({servicesEnabled:current.servicesEnabled,permissionGranted:current.permissionGranted})
    setAcceptAfter(current.acceptAfter)
    setRecordingError(current.error)
  }

  useEffect(() => {
    let mounted = true
    mountedRef.current = true
    let reading=false, refreshQueued=false
    const update = async () => {
      if(reading){refreshQueued=true;return}
      reading=true
      try {
        const current = await readBackgroundRide(seed)
        if (mounted) {
          setRide(current.ride)
          setRegistered(current.registered); setRecovering(current.recovering); setServiceRunning(current.serviceRunning)
    setMonitoring(current.monitoring)
    setChecks({servicesEnabled:current.servicesEnabled,permissionGranted:current.permissionGranted})
          setAcceptAfter(current.acceptAfter)
          setRecordingError(current.error)
          setNow(Date.now())
        }
      } catch (error) {
        if (mounted) setMessage(recordingErrorMessage(error))
      } finally {
        reading=false
        if(mounted&&refreshQueued){refreshQueued=false;void update()}
      }
    }
    const updateReadiness = async () => {
      try {
        const result = await readRecordingReadiness()
        if (mounted) { setReadiness(result); setSetupError('') }
      } catch (error) { if (mounted) setSetupError(recordingErrorMessage(error)) }
    }
    const restore = async () => {
      try { if (seed.lifecycle === 'active') await reconcileBackgroundRide(seed); else if(seed.lifecycle==='paused') await reconcilePausedReminder(seed) } catch (error) { if (mounted) setMessage(recordingErrorMessage(error)) }
      await update()
    }
    void restore()
    if (['ready', 'active', 'paused'].includes(seed.lifecycle)) void updateReadiness()
    const unsubscribe = subscribeToRideRecording(() => { void update() })
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') { void restore(); void updateReadiness() }
    })
    let ticks = 0
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') { setNow(Date.now()); if (++ticks % 5 === 0) void update() }
    }, 1000)
    return () => {
      mounted = false
      mountedRef.current = false
      unsubscribe()
      appState.remove()
      clearInterval(timer)
      // Leaving the screen does not own or stop the recording service.
    }
  }, [seed])

  const run = async (action: () => Promise<unknown>, success: string, pending = 'Working…') => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMessage(pending)
    try {
      await action()
      if (mountedRef.current) setMessage(success)
    } catch (error) {
      if (mountedRef.current) setMessage(recordingErrorMessage(error))
    } finally {
      try { if (mountedRef.current) await refresh() } catch (error) { if (mountedRef.current) setMessage(recordingErrorMessage(error)) }
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }

  const discard = () => {
    if (busyRef.current) return
    Alert.alert('Discard this ride?', 'This cannot be undone. The unsaved ride will be removed from this phone.', [
      { text: 'Keep Ride', style: 'cancel' },
      { text: 'Discard Ride', style: 'destructive', onPress: () => {
        if (busyRef.current) return
        busyRef.current = true; setBusy(true)
        void discardBackgroundRide(seed).then(onClose).catch(async error => {
          if(await isRideDiscarded(seed.id).catch(()=>false)){if(mountedRef.current){setCleanupPending(true);setMessage('Ride discarded. Remaining local cleanup was not confirmed. Retry cleanup or return Home; starting a new ride retries it.')}return}
          if (mountedRef.current) setMessage(recordingErrorMessage(error))
          try { await refresh() } catch { /* Preserve the original error. */ }
        }).finally(() => { busyRef.current = false; if (mountedRef.current) setBusy(false) })
      } }
    ], { cancelable: false })
  }
  const leave = () => {
    if (busyRef.current) return
    if (ride.lifecycle === 'review' || ride.lifecycle === 'ending') {
      Alert.alert('This ride is not saved yet', 'Keep reviewing to save it, or discard it.', [
        { text: 'Keep Reviewing', style: 'cancel' },
        { text: 'Discard Ride', style: 'destructive', onPress: discard }
      ], { cancelable: false })
    } else onClose()
  }
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busyRef.current) return true
      if (showMap) setShowMap(false)
      else leave()
      return true
    })
    return () => handler.remove()
  }, [ride.lifecycle, showMap, onClose])

  const start = () => void run(async () => {
    await requestBackgroundRidePermission()
    if (!mountedRef.current) return
    await notificationAccess(false)
    if (!mountedRef.current) return
    const currentReadiness = await readRecordingReadiness()
    if (!mountedRef.current) return
    setReadiness(currentReadiness)
    await startBackgroundRide(seed)
  }, 'Recorder started. Check GPS status and the recording notification before locking the screen.', 'Preparing recording…')
  const pause = () => void run(() => pauseBackgroundRide(seed), 'Ride paused')
  const resume = start
  const end = () => void run(async () => {
    if(mountedRef.current)setCompletion('ending')
    try {
      await endBackgroundRide(seed)
      if(mountedRef.current)setCompletion('saving')
      await saveBackgroundRide(seed)
      if(mountedRef.current)setVerification(null)
    } finally { if(mountedRef.current)setCompletion(null) }
  }, 'Ride saved on this phone. Cloud sync is separate.', 'Ending and saving on this device…')
  const save = () => void run(async () => {
    await saveBackgroundRide(seed)
    setVerification(null)
  }, 'Ride saved safely on this phone')
  const sync = () => void run(async () => {
    const current = await readBackgroundRide(seed)
    await syncRide(current.ride)
    setVerification(null)
  }, 'Ride synced. Use Verify Backend Processing for county details.', 'Syncing… Network wait is limited to 25 seconds.')

  const verify = () =>
    void run(async () => {
      const result = await verifySyncedRide(ride.id)
      setVerification(result)
    }, 'Backend verification refreshed', 'Verifying… Network wait is limited to 25 seconds.')

  const timing = ride.lifecycle === 'active' || ride.lifecycle === 'paused'
    ? calculateRideTiming(ride, new Date(now).toISOString())
    : ride.metrics
  const speed = liveSpeed(ride, acceptAfter, now)
  const health = recordingHealth(ride, registered, acceptAfter, now, { ...checks, error:recordingError,recovering,serviceRunning })
  const setupVisible = ['ready', 'active', 'paused'].includes(ride.lifecycle)
  const openSettings = () => { void Linking.openSettings().catch(error => setMessage(recordingErrorMessage(error))) }

  const continuousKm = useMemo(() => continuousDistanceKm(prepareRoute(ride.points, ride.recordingBreaks).segments), [ride.points, ride.recordingBreaks])

  const gaps = useMemo(() => recordedGaps(ride), [ride.points, ride.recordingBreaks])
  const diagnostics = ride.recordingDiagnostics
  const rideAnalysis = useMemo(() => postRideAnalysis(ride), [ride])
  const altitude = useMemo(() => elevationAnalysis(ride), [ride])

  if(cleanupPending)return <View style={styles.container}><Text style={styles.title}>Ride discarded</Text><Text>{message}</Text><Button title="Retry cleanup" disabled={busy} onPress={discard}/><Button title={closeLabel} disabled={busy} onPress={onClose}/></View>

  if (completion) return <RideCompletion phase={completion}/>

  if (ride.lifecycle === 'ready') return <RideReadyView ride={ride} readiness={readiness} setupError={setupError}
    busy={busy} message={message === 'Ready' ? '' : message} onStart={start} onClose={leave} closeLabel={closeLabel}
    onChooseBike={onChooseBike ? () => onChooseBike(ride) : undefined}
    onSettings={() => onOpenSettings ? onOpenSettings(ride) : openSettings()} />

  if (showMap && ride.lifecycle === 'saved') return <RouteMapScreen ride={ride} onClose={() => setShowMap(false)} />

  if (ride.lifecycle === 'saved' || ride.lifecycle === 'review') return <PostRideAnalysis
    ride={ride} busy={busy} message={message} recordingError={recordingError}
    verificationText={verification ? `${countyVerificationText(verification)} • Server distance: ${km(verification.ride?.distance_km ?? 0)} km • County sum: ${km(verification.countyCoverage.reduce((total, row) => total + (row.ride_km_in_county ?? 0), 0))} km. Stored geometry does not certify distance accuracy.` : null}
    onSave={save} onSync={sync} onVerify={verify} onMap={() => setShowMap(true)} onDiscard={discard} onClose={leave} closeLabel={closeLabel} />

  return (
    <View style={{flex:1,backgroundColor:"#F6F7F2"}}><StatusBar barStyle="dark-content"/><ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>CYCLE BUD · RECORD</Text>
      <Text style={styles.title}>{ride.lifecycle === 'active' ? 'Ride recording' : ride.lifecycle === 'paused' ? 'Ride paused' : 'Ready to ride'}</Text>
      <Text style={styles.detail}>{new Date(ride.startedAt ?? ride.createdAt).toLocaleString()}</Text>

      <Text style={styles.detail}>Bicycle: {ride.bikeName ?? (ride.bikeId ? 'Linked bicycle' : 'Not assigned')}</Text>
      <RideCockpit ride={ride} health={health} speed={speed.kmh} elapsed={timing.durationSec} paused={timing.pausedTimeSec} peak={rideAnalysis.peak} ascent={altitude.ascent} descent={altitude.descent}/>
      {ride.lifecycle==='paused' ? <Text style={styles.detail}>GPS recording is paused. Resume continues this same ride. Auto-pause is off.</Text> : null}
      {ride.syncedAt ? <Text style={styles.detail}>Synced: {new Date(ride.syncedAt).toLocaleString()}</Text> : null}
      {setupVisible && (setupError || (readiness && (readiness.location !== 'Location permissions granted' || readiness.notifications === 'denied'))) ? <View style={styles.setup}>
        <Text style={styles.warning}>{setupError || (readiness?.location !== 'Location permissions granted' ? readiness?.location : 'Recording notifications are disabled.')}</Text>
        <Button color="#176747" disabled={busy} title="Fix Recording Settings" onPress={()=>onOpenSettings ? onOpenSettings(ride) : openSettings()} />
      </View> : null}
      {recordingError ? <Text style={styles.error}>Recording error: {recordingError}</Text> : null}
      <Text style={styles.message}>{message}</Text>

      {ride.syncState === 'synced' ? <Button color="#176747" disabled={busy} title="Verify Backend Processing" onPress={verify} /> : null}
      {ride.syncState === 'failed' && ride.syncError ? (
        <Text style={styles.error}>Sync error: {ride.syncError}</Text>
      ) : null}
      {verification ? <View style={styles.verification}>
        <Text>{countyVerificationText(verification)}</Text>
        <Text>{verification.ride?.measurement_version === 'segments_v2' ? 'Server method: segmented v2' : 'Server method: legacy'}</Text>
        <Text>Server distance: {km(verification.ride?.distance_km ?? 0)} km • County sum: {km(verification.countyCoverage.reduce((sum, row) => sum + (row.ride_km_in_county ?? 0), 0))} km</Text>
        {verification.ride?.measurement_version === 'segments_v2' ? <Text>Outside county coverage: {km(verification.ride.unassigned_distance_km ?? 0)} km. County totals are rounded down to metres; small rounding differences are expected.</Text> : <Text>Older rides retain their original calculation. They have not been automatically recalculated.</Text>}
      </View> : null}

      {(ride.lifecycle==='active'||ride.lifecycle==='paused') ? <NavigationPanel ride={ride} now={now} acceptAfter={acceptAfter}/> : null}
      <Button color="#176747" title={showDiagnostics ? 'Hide Recording Diagnostics' : 'Recording Diagnostics'} onPress={() => setShowDiagnostics(value => !value)} />
      {showDiagnostics ? <View style={styles.setup}>
        <Button title="Mark camera test end" disabled={busy} onPress={() => void run(() => markRideInterruption(seed, 'camera_interaction_ended'), 'End marker recorded.')} />
        <Button title="Mark camera test start" disabled={busy} onPress={() => void run(() => markRideInterruption(seed), 'Test marker saved. Use the camera only when safely stopped.')} />
        {ride.lifecycle === 'active' ? <Button color="#176747" disabled={busy} title="Check recorder" onPress={() => void run(() => reconcileBackgroundRide(ride), 'Registration checked. Verify fresh saved GPS fixes.')} /> : null}
        <Text style={styles.detail}>Continuous GPS segments: {km(continuousKm)} km. Known pauses, restarts and gaps over 60 seconds are excluded. GPS drift can add distance.</Text>
        <Text style={styles.state}>Recording diagnostics</Text>
        <Text>Requested sampling: every 3 seconds, no minimum movement. Android delivery may vary. Auto-pause is not enabled.</Text>
        <Text>Saved GPS points: {ride.points.length} • Unclassified gaps over 60s: {gaps.filter(g => g.reason === 'unclassified').length}</Text>
        {diagnostics ? <>
          <Text>Delivered / accepted: {diagnostics.delivered} / {diagnostics.accepted} • Batches: {diagnostics.batches}</Text>
          <Text>Rejected: {diagnostics.beforeSession} before session, {diagnostics.invalid} invalid, {diagnostics.duplicateOrOlder} duplicate or older</Text>
          <Text>Largest newest-fix delivery delay: {(diagnostics.maxNewestFixDelayMs / 1000).toFixed(1)}s</Text>
          <Text>Last callback state: {diagnostics.recent.at(-1)?.appState ?? 'unknown'} (background does not prove the screen was locked)</Text>
        </> : <Text>No callback diagnostics were collected for this ride yet. Older rides retain their original data.</Text>}
        {gaps.slice(-5).map(g => <Text key={g.afterPoint}>After point {g.afterPoint + 1}: {g.seconds.toFixed(1)}s • {g.reason}</Text>)}
        <Text>The report includes timestamps and ride ID, but no coordinates or account details. It contains all gap intervals and the last 30 successful batch checkpoints.</Text>
        {ride.recordingEngine === 'kotlin_v1' ? <Text>Kotlin recording · points are saved natively before application import. Paused movement reminders are unavailable in this integration preview.</Text> : null}
        <Button color="#176747" title="Share Recording Report" onPress={() => { void exportRecordingReport(ride, recordingError).then(message => Share.share({ message })).catch(error => setMessage(recordingErrorMessage(error))) }} />
      </View> : null}
      <View style={styles.spacer} />
      {(ride.lifecycle === 'active' || ride.lifecycle === 'paused') ? <Text style={styles.detail}>Back returns Home without ending this ride. Use Return to Ride to reopen it.</Text> : null}
      <Button color="#176747" disabled={busy} title={closeLabel} onPress={leave} />
    </ScrollView><View style={styles.footer}>
      {ride.lifecycle === 'active' && <Button color="#176747" disabled={busy} title="Pause" onPress={pause} />}

      {ride.lifecycle === 'paused' && <Button color="#176747" disabled={busy} title="Resume" onPress={resume} />}
      {(ride.lifecycle === 'active' || ride.lifecycle === 'paused' || ride.lifecycle === 'ending') && (
        <Button color="#b5482a" disabled={busy} title="End Ride" onPress={() => {
          if (busyRef.current) return
          Alert.alert('End this ride?', 'End recording and save this ride on your phone. Cloud sync can happen later.', [
            { text: 'Keep Riding', style: 'cancel' }, { text: 'End & save ride', style: 'destructive', onPress: end }
          ], { cancelable: false })
        }} />
      )}
      {(ride.lifecycle==='paused'||(ride.lifecycle==='active'&&/SQLITE_FULL|database or disk is full/i.test([message,recordingError].join(' ')))) ? <Button color="#a83c32" disabled={busy} title="Discard Ride" onPress={discard} /> : null}
    </View></View>
  )
}

const styles = StyleSheet.create({
  footer:{padding:16,gap:12,backgroundColor:'#FFF',borderTopWidth:1,borderTopColor:'#DCE3D5'},
  container: { flexGrow: 1, backgroundColor: '#F6F7F2', padding: 24, paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) + 16 : 48, paddingBottom: 40, gap: 16 },
  title: { fontSize: 30, fontWeight: '700', color:'#233E28' },
  state: { fontWeight: '600' },
  metric: { fontSize: 52, fontWeight: '700', color: '#155b40' },
  unit: { fontSize: 22 },
  eyebrow: { fontSize: 12, letterSpacing: 2, color: '#357052', fontWeight: '700' },
  card: { backgroundColor: '#fff', padding: 20, borderRadius: 20, gap: 16 },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  metricCell: { flexGrow: 1, minWidth: 120, gap: 6 },
  metricLabel: { color: '#476153', fontSize: 13 },
  value: { fontSize: 30, fontWeight: '600', color: '#172922' },
  detail: { color: '#555' },
  message: { marginVertical: 12 },
  saved: { fontWeight: '600', marginTop: 8 },
  error: { color: '#8a1c1c' },
  verification: { marginTop: 8, lineHeight: 20 },
  setup: { padding: 14, gap: 10, backgroundColor: '#f2f5f3', borderRadius: 8 },
  warning: { color: '#713b00', backgroundColor: '#fff1d6', padding: 12, lineHeight: 21 },
  spacer: { height: 12 }
})
