import { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context'
import type { Session } from '@supabase/supabase-js'
import type { AppView, RootSection } from '../../domain/navigation/appView'
import { backView } from '../../domain/navigation/appView'
import { createLocalRide } from '../../domain/rides/factory'
import type { LocalRide } from '../../domain/rides/types'
import type { Bike } from '../../services/garage/garage'
import { loadCachedBikes } from '../../services/garage/garage'
import { loadRiderPreferences } from '../../services/garage/riderPreferences'
import { findRecoverableRide } from '../../services/rides/localRideStore'
import { stopSyncQueue } from '../../services/rides/rideSync'
import { readBackgroundRide, recordingErrorMessage, subscribeToRideRecording } from '../../services/location/backgroundRideLocation'
import { HomeScreen } from '../home/HomeScreen'
import { ExploreScreen } from '../explore/ExploreScreen'
import { ProfileScreen } from '../profile/ProfileScreen'
import { GarageScreen } from '../garage/GarageScreen'
import { RideScreen } from '../ride/RideScreen'
import { RideHistoryScreen } from '../history/RideHistoryScreen'
import { CloudRidesScreen } from '../cloud/CloudRidesScreen'
import { CountyAnalysisScreen } from '../counties/CountyAnalysisScreen'
import { CountyMapScreen } from '../counties/CountyMapScreen'
import { RecordingSettings } from '../settings/RecordingSettings'
import { SyncQueueScreen } from '../sync/SyncQueueScreen'
import { UpcomingScreen } from './UpcomingScreen'
import { AppShell } from './AppShell'
import { palette as c } from '../ui/theme'
export function MvpNavigator({ session, view, setView }: {
  session: Session; view: AppView; setView: (view: AppView | ((previous: AppView) => AppView)) => void
}) {
  const userId = session.user.id
  const homeScroll=useRef({owner:userId,y:0})
  if(homeScroll.current.owner!==userId)homeScroll.current={owner:userId,y:0}
  const [badge, setBadge] = useState<LocalRide | null>(null), [message, setMessage] = useState('')
  const [opening, setOpening] = useState(false)
  const [selectionEpoch, setSelectionEpoch] = useState(0)
  const alive = useRef(false), rideRef = useRef<LocalRide | null>(null), viewRef = useRef(view), entryLock = useRef(false)
  viewRef.current = view
  const showBadge = (ride: LocalRide | null) => {
    rideRef.current = ride
    setBadge(current => current?.id === ride?.id && current?.lifecycle === ride?.lifecycle ? current : ride)
  }
  useEffect(() => {
    alive.current = true
    const off = subscribeToRideRecording(() => {
      const current = viewRef.current
      const seed = rideRef.current ?? (current.name === 'ride' ? current.initialRide : null)
      if (!seed || seed.userId !== userId) return
      void readBackgroundRide(seed).then(state => {
        if (alive.current) showBadge(['active', 'paused', 'ending', 'review'].includes(state.ride.lifecycle) ? state.ride : null)
      }).catch(() => undefined)
    })
    return () => { alive.current = false; off(); stopSyncQueue(userId) }
  }, [userId])
  useEffect(() => {
    let current = true
    void findRecoverableRide(userId).then(ride => { if (current && alive.current) showBadge(ride) }).catch(error => { if (current && alive.current) setMessage(recordingErrorMessage(error)) })
    return () => { current = false }
  }, [userId, view.name])
  const close = useCallback(() => setView(backView(view)), [view, setView])
  const root = ['home', 'explore', 'profile', 'community', 'market'].includes(view.name)
  useEffect(() => {
    if (!root) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (view.name === 'home') return false; setView({ name: 'home' }); return true })
    return () => sub.remove()
  }, [root, view.name, setView])
  const prepare = (bike: Bike | null) => setView({ name: 'ride', initialRide: createLocalRide({ userId, bikeId: bike?.id, bikeName: bike?.name }) })
  const openRide = async (bike?: Bike | null, forceChoose = false) => {
    if (entryLock.current) return
    const requestedFrom = viewRef.current
    entryLock.current = true; setOpening(true); setMessage('')
    try {
      const existing = await findRecoverableRide(userId)
      if (!alive.current || viewRef.current !== requestedFrom) return
      if (existing) { setView({ name: 'ride', initialRide: existing }); return }
      if (forceChoose) { setView({ name: 'garage', choosing: true, origin: 'home', returnRide: createLocalRide({ userId }) }); return }
      if (bike === undefined) {
        const [preferences, bikes] = await Promise.all([loadRiderPreferences(userId), loadCachedBikes(userId)]).catch(()=>[null,[]] as const)
        if (!alive.current || viewRef.current !== requestedFrom) return
        bike = bikes.find(b => b.id === preferences?.primaryBikeId && !b.retired_at) ?? null
      }
      prepare(bike ?? null)
    } catch (error) { if (alive.current) setMessage(recordingErrorMessage(error)) }
    finally { entryLock.current = false; if (alive.current) setOpening(false) }
  }
  const choose = async (bike: Bike | null) => {
    if (entryLock.current) return
    const requestedFrom = viewRef.current
    entryLock.current = true
    try {
      const existing = await findRecoverableRide(userId)
      if (!alive.current || viewRef.current !== requestedFrom) return
      if (existing) { setView({ name: 'ride', initialRide: existing }); return }
      const draft = requestedFrom.name === 'garage' ? requestedFrom.returnRide : null
      if (draft?.lifecycle === 'ready' && draft.userId === userId) {
        setView({ name: 'ride', initialRide: { ...draft, bikeId: bike?.id ?? null, bikeName: bike?.name ?? null } })
      } else prepare(bike)
    } catch (error) { if (alive.current) { setMessage(recordingErrorMessage(error)); setSelectionEpoch(value => value + 1) } }
    finally { entryLock.current = false }
  }
  let content
  switch (view.name) {
    case 'home': content = <HomeScreen key={userId} scrollMemory={homeScroll.current} session={session} onStartRide={bike => void openRide(bike)}
      onChangeBike={() => void openRide(null, true)} onRecoverRide={ride => ride.lifecycle==='saved'?setView({ name: 'ride', initialRide: ride }):void openRide()}
      onWorkshop={(bike,recordId)=>setView({name:"workshop",bikeId:bike.id,bikeName:bike.name,recordId})} onOpenHistory={() => setView({ name: 'history', origin: 'home' })} onOpenGarage={() => setView({ name: 'garage', choosing: false, origin: 'home' })}
      onOpenSettings={() => setView({ name: 'settings', firstUse: false, origin: 'home' })}
      onOpenCounties={() => setView({ name: 'counties', origin: 'home' })} onOpenSync={() => setView({ name: 'sync' })} />; break
    case 'explore': content = <ExploreScreen key={userId} onPrepare={()=>void openRide()} userId={userId} onCounty={(county,summaries,summaryAsOf)=>setView({name:'countyMap',code:county.code,countyName:county.name,summaries,summaryAsOf,origin:'explore'})} onCounties={() => setView({ name: 'counties', origin: 'explore' })} />; break
    case 'profile': content = <ProfileScreen session={session} onGarage={() => setView({ name: 'garage', choosing: false, origin: 'profile' })}
      onHistory={() => setView({ name: 'history', origin: 'profile' })} onSettings={() => setView({ name: 'settings', firstUse: false, origin: 'profile' })}
      onCounties={() => setView({ name: 'counties', origin: 'profile' })} onSync={() => setView({ name: 'sync' })} />; break
    case 'community': case 'market': content = <UpcomingScreen area={view.name} onHome={() => setView({ name: 'home' })} />; break
    case 'sync': content = <SyncQueueScreen userId={userId} onClose={close} onRide={ride => setView({ name: 'ride', initialRide: ride, returnTo: 'sync' })} />; break
    case 'history': content = <RideHistoryScreen userId={userId} onClose={close} closeLabel={'Back to ' + (view.origin === 'home' ? 'Home' : 'Profile')}
      onOpenCloud={() => setView({ name: 'cloud', origin: view.origin })}
      onOpenRide={ride => setView({ name: 'ride', initialRide: ride, returnTo: 'history', historyOrigin: view.origin })} />; break
    case 'cloud': content = <CloudRidesScreen userId={userId} onClose={close} />; break
    case 'workshop': {
      const {MaintenanceScreen}:typeof import('../garage/MaintenanceScreen')=require('../garage/MaintenanceScreen')
      content=<MaintenanceScreen key={userId+view.recordId} userId={userId} bikeId={view.bikeId} bikeName={view.bikeName} recordId={view.recordId} canEdit={false} onClose={close}/>;break
    }
    case 'garage': content = <GarageScreen key={userId + selectionEpoch} userId={userId} choosing={view.choosing} onChoose={bike => void choose(bike)} onClose={close}
      onRetired={bikeId => { if (view.returnRide?.lifecycle === 'ready' && view.returnRide.bikeId === bikeId) setView({ ...view, returnRide: { ...view.returnRide, bikeId: null, bikeName: null } }) }}
      closeLabel={view.returnRide ? 'Back to Ready to Ride' : 'Back to ' + (view.origin === 'profile' ? 'Profile' : 'Home')} />; break
    case 'counties': content = <CountyAnalysisScreen userId={userId} onClose={close}
      closeLabel={'Back to ' + (view.origin === 'profile' ? 'Profile' : view.origin === 'home' ? 'Home' : 'Explore')}
      onOpenCounty={(code, countyName, summaries, summaryAsOf) => setView({ name: 'countyMap', code, countyName, summaries, summaryAsOf, origin: view.origin })} />; break
    case 'countyMap': content = <CountyMapScreen key={userId + view.code} code={view.code} name={view.countyName}
      summary={view.summaries?.find(row => row.code === view.code)} summaryAsOf={view.summaryAsOf} onClose={close}
      onSelectCounty={(code, countyName) => setView({ ...view, code, countyName })} />; break
    case 'settings': content = <RecordingSettings userId={userId} firstUse={view.firstUse} onClose={close}
      onComplete={close} />; break
    case 'ride': content = view.initialRide && view.initialRide.userId !== userId ? <View><Text>Ride unavailable for this account.</Text></View>
      : <RideScreen key={view.initialRide?.id ?? userId} session={session} initialRide={view.initialRide} onClose={close}
        onChooseBike={ride => { if (ride.lifecycle === 'ready') setView({ name: 'garage', choosing: true, origin: 'home', returnRide: ride }) }}
        closeLabel={view.returnTo === 'history' ? 'Back to Ride History' : view.returnTo === 'sync' ? 'Back to Sync' : 'Back to Home'}
        onOpenSettings={ride => setView({ name: 'settings', firstUse: false, returnRide: ride, returnTo: view.returnTo, historyOrigin: view.historyOrigin })} />; break
  }
  const section = (root ? view.name : 'profile') as RootSection
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    {root || view.name === 'sync' ? <AppShell section={section} onProfile={() => setView({ name: 'profile' })}
      onSection={name => setView({ name })} onRide={() => void openRide()}>
      {badge && view.name!=='home' ? <Pressable accessibilityRole="button" accessibilityLabel="Return to unfinished ride" onPress={() => setView({ name: 'ride', initialRide: rideRef.current ?? badge })} style={styles.badge}>
        <Text style={styles.badgeText}>{badge.lifecycle === 'active' ? 'Ride in progress' : badge.lifecycle === 'paused' ? 'Ride paused' : 'Ride needs review'} · Return to ride ›</Text></Pressable> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
      {opening ? <Text style={styles.notice}>Opening your ride…</Text> : null}
      {content}
    </AppShell> : <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.nested}>{message ? <Text style={styles.error}>{message}</Text> : null}{content}</SafeAreaView>}
  </SafeAreaProvider>
}
const styles = StyleSheet.create({ nested: { flex: 1, backgroundColor: c.canvas }, badge: { backgroundColor: c.pale, marginHorizontal: 20, marginBottom: 5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 44 },
  badgeText: { color: c.deep, fontSize: 14, lineHeight: 21, fontWeight: '600' }, error: { color: c.alert, paddingHorizontal: 20, paddingVertical: 6 },
  notice: { color: c.muted, paddingHorizontal: 20, paddingVertical: 5 } })

