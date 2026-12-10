import {useState} from 'react'
import { Platform, ScrollView, StatusBar, StyleSheet, Text, View, Image } from 'react-native'
import type { LocalRide } from '../../domain/rides/types'
import type { RecordingReadiness } from '../../services/location/recordingReadiness'
import { Action, Card, textStyles as t } from '../ui/Controls'
import { palette as c } from '../ui/theme'

// Presentation only. Opening this view never requests permissions or starts GPS.
export function RideReadyView({ ride, readiness, setupError, busy, message, onStart, onChooseBike, onSettings, onClose, closeLabel }: {
  ride: LocalRide; readiness: RecordingReadiness | null; setupError: string; busy: boolean; message: string
  onStart: () => void; onChooseBike?: () => void; onSettings: () => void; onClose: () => void; closeLabel: string
}) {
  const [showMap,setShowMap]=useState(false)
  const StartMap=showMap?require('./StartMap').StartMap:null
  const locationGranted = readiness?.location === 'Location permissions granted'
  const locationText = setupError ? 'Location settings could not be checked' : readiness?.location ?? 'Checking location settings…'
  const notifications = !readiness ? 'Checking notification settings…'
    : readiness.notifications === 'granted' ? 'Recording notifications allowed'
    : readiness.notifications === 'denied' ? 'Recording notifications are disabled'
    : readiness.notifications === 'check-settings' ? 'Check recording notifications in phone settings'
    : 'Recording notification settings depend on this device'

  return <View style={styles.screen}><ScrollView style={styles.scroll} contentContainerStyle={[t.page, styles.page]}>
    <StatusBar barStyle="dark-content" />
    <View style={styles.intro}>
      <Image source={require('../../../assets/branding/cyclebud-icon.png')} accessibilityLabel="Cycle Bud" style={{width:48,height:48,borderRadius:14}}/><Text style={styles.heroEyebrow}>YOUR NEXT JOURNEY</Text>
      <Text accessibilityRole="header" style={styles.heroTitle}>Ready to ride?</Text>
      <Text style={styles.heroCopy}>A deliberate start. A journey worth keeping.</Text>
    </View>
    <View accessibilityLiveRegion="polite" style={styles.status}>
      <Text style={styles.statusTitle}>Not recording</Text>
      <Text style={t.body}>Your ride begins when you press Start Ride.</Text>
    </View>
    <Card><Text style={t.eyebrow}>START LOCATION</Text><Text style={t.body}>Preview your position before recording. Opening the map contacts Mapbox for this area.</Text><Action secondary title={showMap?'Close start map':'Show my location on map'} onPress={()=>setShowMap(v=>!v)} />{StartMap?<StartMap/>:null}</Card>
    <Card>
      <Text style={t.eyebrow}>BICYCLE</Text>
      <Text style={t.heading}>{ride.bikeName ?? (ride.bikeId ? 'Selected bicycle' : 'No bicycle selected')}</Text>
      <Text style={t.body}>{ride.bikeId ? 'This bicycle will be linked to your saved ride.' : 'You can record without a bicycle. Add one to your Garage whenever you like.'}</Text>
      {onChooseBike ? <Action secondary title={ride.bikeId ? 'Change Bicycle' : 'Choose Bicycle'} disabled={busy} onPress={onChooseBike} /> : null}
    </Card>
    <Card>
      <Text style={t.eyebrow}>LOCATION & GPS</Text>
      <Text accessibilityLiveRegion="polite" style={locationGranted && !setupError ? t.heading : t.body}>{locationText}</Text>
      <Text style={t.body}>Recorder GPS fix not yet checked. After you start, check that GPS points are arriving before setting off.</Text>
      <Text style={t.body}>{notifications}</Text>
      {setupError ? <Text style={t.error}>{setupError}</Text> : null}
      <Action secondary title="Recording Settings" disabled={busy} onPress={onSettings} />
    </Card>
    <Text style={styles.hint}>Internet is not required to record your ride.</Text>
    <Action secondary title={closeLabel} disabled={busy} onPress={onClose} />
  </ScrollView><View style={styles.footer}>
    {message ? <Text accessibilityLiveRegion="polite" style={busy ? t.body : t.error}>{message}</Text> : null}
    <Action title={busy ? 'Starting Ride…' : 'Start Ride'} disabled={busy} onPress={onStart} />
    <Text style={styles.hint}>Location permission is requested when needed.</Text>
  </View></View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.canvas },
  scroll: { flex: 1 },
  page: { paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) + 16 : 48 },
  footer: { padding: 20, paddingTop: 14, gap: 10, backgroundColor: c.white, borderTopWidth: 1, borderTopColor: c.line },
  intro: { gap: 14, backgroundColor:c.deep, borderRadius:28, padding:24 },
  heroEyebrow:{color:"#C6D8B5",fontSize:12,letterSpacing:2,fontWeight:"700"},
  heroTitle:{color:c.white,fontSize:36,fontWeight:"700"},
  heroCopy:{color:"#DCE3D5",fontSize:16,lineHeight:24},
  status: { borderRadius: 16, padding: 18, gap: 6, backgroundColor: c.mist },
  statusTitle: { fontSize: 17, fontWeight: '700', color: c.deep },
  hint: { color: c.muted, fontSize: 13, lineHeight: 20 }
})
