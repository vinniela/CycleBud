import { displayRoute } from '../../domain/rides/displayRoute'
import { speedMap } from '../../domain/rides/speedMap'
import { useEffect, useMemo, useState } from 'react'
import { BackHandler, StatusBar, Button, Linking, StyleSheet, Text, View } from 'react-native'
import { WebView } from 'react-native-webview'
import type { LocalRide } from '../../domain/rides/types'
import { buildRouteHtml } from './routeHtml'
import { prepareRoute } from './routeData'

export function RouteMapScreen({ ride, onClose }: { ride: LocalRide; onClose: () => void }) {
  const [speedMode,setSpeedMode]=useState(false)
  const heat=useMemo(()=>speedMap(ride),[ride])
  const route = useMemo(() => displayRoute(ride), [ride])
  const source = useMemo(() => ({ html: buildRouteHtml(ride.points, ride.recordingBreaks,ride,speedMode) }), [ride,speedMode])
  const [status, setStatus] = useState('Loading route…')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true })
    return () => subscription.remove()
  }, [onClose])
  useEffect(() => {
    const timer = setTimeout(() => setStatus(current => current === 'Loading route…' ? 'The map is taking longer than expected. You can reload or return to the ride.' : current), 15000)
    return () => clearTimeout(timer)
  }, [attempt])
  return (
    <View style={styles.container}><StatusBar barStyle="dark-content"/>
      <View style={styles.header}>
        <Text style={styles.title}>{speedMode?'Route by speed':'Recorded route'}</Text>
        <Button color="#176747" title={speedMode?'Show Route':'Colour Route by Speed'} disabled={!speedMode&&!heat.edges.length} onPress={()=>setSpeedMode(v=>!v)} />
        {speedMode ? <Text style={styles.detail}>Blue 0 · Green {((heat.peak??0)/3).toFixed(1)} · Orange {((heat.peak??0)*2/3).toFixed(1)} · Red {(heat.peak??0).toFixed(1)} km/h. Grey: speed unavailable. Relative to this ride.</Text> : !heat.edges.length ? <Text style={styles.detail}>Usable speed segments are unavailable.</Text> : null}
        <Text style={styles.detail}>{ride.metrics.distanceKm.toFixed(2)} km • {route.coordinates.length} displayed GPS points</Text>
        <Text style={styles.detail}>{speedMode?'Colours: average of adjacent GPS speeds • Dots: start/finish':'Green: recorded trace • Green dot: start • Red dot: finish'}</Text>
        {route.gaps.length > 0 ? <Text style={styles.warning}>{route.gaps.length} unclassified gap(s) longer than 60 seconds. Orange dashed lines connect the endpoints; the path between them is unknown.</Text> : null}
        {route.pauses.length > 0 ? <Text style={styles.detail}>{route.pauses.length} pause boundary/boundaries • grey dots; no route drawn across pauses.</Text> : null}
        {route.restarts.length > 0 ? <Text style={styles.detail}>{route.restarts.length} recorder restart(s) • purple dots.</Text> : null}
        {!ride.recordingBreaksComplete ? <Text style={styles.warning}>Older ride: individual pauses were not stored; gaps may include pauses.</Text> : null}
        {route.omitted > 0 ? <Text style={styles.warning}>{route.omitted} point(s) could not be displayed.</Text> : null}
        <View style={styles.buttons}>
          <Button title="Back to Ride" onPress={onClose} />
          {route.coordinates.length > 0 ? <Button title="Reload map" onPress={() => { setStatus('Loading route…'); setAttempt(value => value + 1) }} /> : null}
        </View>
        {status && route.coordinates.length > 0 ? <Text style={styles.detail}>{status}</Text> : null}
      </View>
      {route.coordinates.length === 0 ? <Text style={styles.empty}>This ride has no GPS points that can be displayed on the map.</Text> : (
        <WebView key={attempt} source={source} style={styles.map}
          originWhitelist={['*']} javaScriptEnabled cacheEnabled cacheMode="LOAD_DEFAULT"
          userAgent="CycleBud/0.7.3 (ke.cyclebud.mobile; recorded-route-viewer)"
          geolocationEnabled={false} allowFileAccess={false} allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false} mixedContentMode="never" setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={request => {
            if (request.url === 'about:blank' || request.url.startsWith('about:blank#')) return true
            if (request.url === 'https://www.openstreetmap.org/copyright') {
              void Linking.openURL(request.url).catch(() => setStatus('Could not open map attribution.'))
            }
            return false
          }}
          onMessage={event => {
            if (event.nativeEvent.data === 'ready') setStatus('')
            else if (event.nativeEvent.data === 'error') setStatus('Could not draw this route. Try Reload map.')
          }}
          onError={() => setStatus('Map could not load. Try Reload map.')}
          onRenderProcessGone={() => setStatus('Map display stopped. Try Reload map.')}
          onContentProcessDidTerminate={() => setStatus('Map display stopped. Try Reload map.')}
        />
      )}
      <Text style={styles.footer}>Small arrows show recorded direction; arrow density changes with zoom. Streets need internet. This is not turn-by-turn navigation.</Text>
    </View>
  )
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: { paddingTop: 34, paddingHorizontal: 16, paddingBottom: 8, gap: 5 },
  title: { fontSize: 26, fontWeight: '700', color: '#172922' },
  detail: { color: '#46544c', fontSize: 12, lineHeight: 17 },
  warning: { color: '#8b470f', fontSize: 12, lineHeight: 17 },
  buttons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
  map: { flex: 1, backgroundColor: '#eef2ed' },
  empty: { padding: 24, color: '#555' },
  footer: { padding: 12, paddingBottom: 20, fontSize: 12, color: '#555' }
})
