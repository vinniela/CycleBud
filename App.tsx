// MVP day 1 navigation
import { MvpNavigator } from './src/features/navigation/MvpNavigator'
import { restoredView, type AppView } from './src/domain/navigation/appView'
// County phase 1 navigation
import type { CountyAnalysis } from './src/services/passport/countyAnalysis'
import * as Notifications from 'expo-notifications'
import { loadLocalRide } from './src/services/rides/localRideStore'
import { CountyMapScreen } from './src/features/counties/CountyMapScreen'
import { CloudRidesScreen } from './src/features/cloud/CloudRidesScreen'
import { CountyAnalysisScreen } from './src/features/counties/CountyAnalysisScreen'
import { RecordingSettings } from './src/features/settings/RecordingSettings'
import type { Bike } from './src/services/garage/garage'
import { loadRiderPreferences } from './src/services/garage/riderPreferences'
import './src/services/location/backgroundRideLocation'
import { useEffect, useState } from 'react'
import { Button, AppState, StyleSheet, Text, View } from 'react-native'
import { Observe, ObserveRoot, useObserve } from 'expo-observe'
import type { Session } from '@supabase/supabase-js'
import { GarageScreen } from './src/features/garage/GarageScreen'
import { createLocalRide } from './src/domain/rides/factory'
import type { LocalRide } from './src/domain/rides/types'
import { AuthScreen } from './src/features/auth/AuthScreen'
import { RideHistoryScreen } from './src/features/history/RideHistoryScreen'
import { HomeScreen } from './src/features/home/HomeScreen'
import { RideScreen } from './src/features/ride/RideScreen'
import { findRecoverableRide } from './src/services/rides/localRideStore'
import { startupGate } from './src/services/auth/startupGate'
import { getInitialSession, offlineStartupSession, subscribeToAuth } from './src/services/auth/auth'
import { StartupLoadingScreen } from './src/features/startup/StartupLoadingScreen'

function CycleBudApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [stalled,setStalled]=useState(false)
  const [attempt,setAttempt]=useState(0)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<AppView>({ name: 'home' })
  const { markInteractive } = useObserve()

  // The committed login/home screen is usable after session initialization.
  // Home status checks run independently and do not block its controls.
  useEffect(() => {
    if (ready) markInteractive()
  }, [ready, markInteractive])

  useEffect(() => {
    const gate=startupGate(getInitialSession,offlineStartupSession,next=>{setSession(next);setReady(true);setStalled(false)},()=>setStalled(true),()=>Observe.reportError(new Error('Startup session initialization failed')))
    const unsubscribe=subscribeToAuth((event,next)=>{gate.event(next,event);if(event==='SIGNED_OUT')setView({name:'home'})})
    return ()=>{gate.close();unsubscribe()}
  }, [attempt])

  useEffect(() => {
    if (!session) return
    let alive = true, sequence = 0, first = true
    const restore = async () => {
      const ticket = ++sequence, coldStart = first
      first = false
      try {
        const ride = await findRecoverableRide(session.user.id)
        if (alive && ticket === sequence && ride && ['active', 'paused'].includes(ride.lifecycle)) {
          setView(current => restoredView(current, ride, coldStart))
        }
      } catch { /* Keep navigation usable; Home exposes recovery errors. */ }
    }
    void restore()
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void restore() })
    return () => { alive = false; sequence++; sub.remove() }
  }, [session?.user.id])



  useEffect(() => {
    if(!session)return
    let alive=true
    const openReminder=async (response:Notifications.NotificationResponse|null)=>{
      const data=response?.notification.request.content.data
      if(data?.kind!=='pause_reminder'||typeof data.rideId!=='string')return
      try {
        const ride=await loadLocalRide(data.rideId)
        if(alive&&ride?.userId===session.user.id&&ride.lifecycle==='paused'&&data.episode===`${ride.id}:${ride.pauseStartedAt}`)setView({name:'ride',initialRide:ride})
      } finally { await Notifications.clearLastNotificationResponseAsync() }
    }
    void Notifications.getLastNotificationResponseAsync().then(openReminder).catch(()=>undefined)
    const listener=Notifications.addNotificationResponseReceivedListener(response=>{void openReminder(response).catch(()=>undefined)})
    return ()=>{alive=false;listener.remove()}
  },[session?.user.id])

  if (!ready) {
    if(stalled)return <View style={styles.loading}><Text>Could not confirm the saved session yet.</Text><Text>Reconnect if this device has no saved sign-in, then retry.</Text><Button title="Retry startup" onPress={()=>{setStalled(false);setAttempt(n=>n+1)}}/></View>
    return <StartupLoadingScreen />
  }

  if (!session) return <AuthScreen />

  return <MvpNavigator key={session.user.id} session={session} view={view} setView={setView} />
}

function StartupErrorFallback() {
  return (
    <View style={styles.loading}>
      <Text>Cycle Bud could not display this screen. Close and reopen the app.</Text>
      <Text>If a ride was active, check its recording status after reopening.</Text>
    </View>
  )
}

export default function App() {
  return (
    <ObserveRoot errorBoundaryFallback={<StartupErrorFallback />}>
      <CycleBudApp />
    </ObserveRoot>
  )
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' }
})
