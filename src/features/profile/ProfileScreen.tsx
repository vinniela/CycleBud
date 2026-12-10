import appConfig from '../../../app.json'
import { ProfileEditor } from './ProfileEditor'
import type { ProfileDraft } from '../../services/profile/riderProfile'
import { useEffect, useRef, useState } from 'react'
import { ScrollView, Text, View, StyleSheet } from 'react-native'
import type { Session } from '@supabase/supabase-js'
import { signOut } from '../../services/auth/auth'
import { stopRecordingForSignOut, recordingErrorMessage } from '../../services/location/backgroundRideLocation'
import { getSyncQueueSnapshot, subscribeToSyncQueue } from '../../services/rides/rideSync'
import { checkBackend } from '../../services/supabase/health'
import { NetworkDeadline } from '../../services/network/networkDeadline'
import { Action, Card, LinkRow, textStyles as t } from '../ui/Controls'
import { palette as c } from '../ui/theme'
export function ProfileScreen({ session, onGarage, onHistory, onSettings, onCounties, onSync }: {
  session: Session; onGarage: () => void; onHistory: () => void; onSettings: () => void; onCounties: () => void; onSync: () => void
}) {
  const [identity,setIdentity]=useState<ProfileDraft|null>(null)
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [connection, setConnection] = useState('')
  const [syncing, setSyncing] = useState(getSyncQueueSnapshot(session.user.id).busy)
  const alive = useRef(false), lock = useRef(false)
  useEffect(() => {
    alive.current = true
    const off = subscribeToSyncQueue(() => { if (alive.current) setSyncing(getSyncQueueSnapshot(session.user.id).busy) })
    return () => { alive.current = false; off() }
  }, [session.user.id])
  const logOut = async () => {
    if (lock.current || syncing) return
    lock.current = true; setBusy(true)
    try { await stopRecordingForSignOut(); await signOut() }
    catch (error) { if (alive.current) setMessage(recordingErrorMessage(error)) }
    finally { lock.current = false; if (alive.current) setBusy(false) }
  }
  const connectionDetails = async () => {
    if (lock.current) return
    lock.current = true; setBusy(true); setConnection('Checking connection…')
    try {
      const result = await new NetworkDeadline(12000).run(() => checkBackend())
      if (alive.current) setConnection((result.backendReady ? 'Backend ready' : 'Backend reachable') + ' · ' + result.countyCount + '/47 counties')
    } catch (error) { if (alive.current) setConnection('Connection check: ' + recordingErrorMessage(error)) }
    finally { lock.current = false; if (alive.current) setBusy(false) }
  }
  return <ScrollView contentContainerStyle={t.page}>
    <Text style={t.eyebrow}>YOUR CYCLING HOME</Text><Text style={t.title}>Profile</Text>
    <View style={styles.identityCard}><View style={styles.identity}><View style={styles.avatar}><Text style={styles.initial}>{(identity?.displayName?.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('') || 'CB').toUpperCase()}</Text></View>
      <View style={styles.identityCopy}><Text style={t.heading}>{identity?.displayName || 'Cycle Bud rider'}</Text>{identity?.username?<Text style={t.body}>@{identity.username}</Text>:null}<Text style={t.body}>{identity?.username?'Your rider identity':'Choose a username in Edit rider profile'}</Text></View></View>
      <Text style={t.body}>Your bicycles, journeys and account controls, together.</Text></View>
    <ProfileEditor userId={session.user.id} onIdentity={setIdentity}/>
    <Card><Text style={t.heading}>Your cycling life</Text><LinkRow title="Ride History" detail="Saved rides and cloud backup" onPress={onHistory} />
      <LinkRow title="My Garage" detail="Your bicycles and recorded mileage" onPress={onGarage} />
      <LinkRow title="County Passport" detail="Your counties and recorded paths" onPress={onCounties} />
      <LinkRow title="Sync & Backup" detail={syncing ? 'Bulk synchronization is running' : 'Sync saved rides and review each result'} onPress={onSync} />
      <LinkRow title="Recording & Permissions" detail="Location, notifications and recording options" onPress={onSettings} /></Card>
    <Card><Text style={t.heading}>Account & privacy</Text><Text selectable style={t.body}>{session.user.email ?? "Signed-in account"}</Text><Text style={t.body}>Your account email is excluded from ride recap exports. Profile edits do not publish a ride. Choose what to include before sharing.</Text></Card>
    <Action secondary title="Check Connection Details" disabled={busy} onPress={() => void connectionDetails()} />
    {connection ? <Text accessibilityLiveRegion="polite" style={t.body}>{connection}</Text> : null}
    {message ? <Text accessibilityLiveRegion="polite" style={t.error}>{message}</Text> : null}
    {syncing ? <Text style={t.body}>Finish the current sync, or stop it in Sync & Backup, before signing out.</Text> : null}
    <Action secondary title={busy ? 'Please wait…' : 'Sign Out'} disabled={busy || syncing} onPress={() => void logOut()} />
    <Text style={styles.version}>Cycle Bud · {appConfig.expo.version}</Text>
  </ScrollView>
}
const styles = StyleSheet.create({ identityCard:{backgroundColor:c.mist,borderRadius:28,padding:24,gap:20}, identity: { flexDirection: 'row', gap: 13, alignItems: 'center' }, identityCopy: { flex: 1, gap: 4 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 28, fontWeight: '700', color: c.white }, version: { color: c.muted, fontSize: 12, textAlign: 'center' } })

