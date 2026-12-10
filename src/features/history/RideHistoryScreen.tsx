import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, StatusBar, BackHandler, Button, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import type { LocalRide } from '../../domain/rides/types'
import { listLocalRides } from '../../services/rides/localRideStore'
import { activitySummary, type ActivityPeriod } from '../../domain/rides/activitySummary'

export function RideHistoryScreen({ userId, onOpenRide, onClose, onOpenCloud, closeLabel = 'Back to Home' }: {
  userId: string
  onOpenCloud: () => void
  onOpenRide: (ride: LocalRide) => void
  onClose: () => void
  closeLabel?: string
}) {
  const [rides, setRides] = useState<LocalRide[]>([])
  const [refreshing, setRefreshing] = useState(true)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState<ActivityPeriod>('week')
  const mounted = useRef(false)
  const request = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++request.current
    setRefreshing(true)
    try {
      const all = await listLocalRides()
      const saved = all.filter(ride => ride.userId === userId && ride.lifecycle === 'saved')
        .sort((a, b) => (b.startedAt ?? b.createdAt).localeCompare(a.startedAt ?? a.createdAt))
      if (mounted.current && current === request.current) { setRides(saved); setError('') }
    } catch (failure) {
      if (mounted.current && current === request.current) {
        setError(failure instanceof Error ? failure.message : 'Could not load saved rides. Please retry.')
      }
    } finally {
      if (mounted.current && current === request.current) setRefreshing(false)
    }
  }, [userId])
  useEffect(() => {
    mounted.current = true
    void refresh()
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh()
    })
    return () => { mounted.current = false; request.current++; listener.remove() }
  }, [refresh])
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true })
    return () => listener.remove()
  }, [onClose])

  const activity = activitySummary(rides, userId, period)
  const periods: { value: ActivityPeriod; label: string }[] = [{ value: 'today', label: 'Today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]

  return (
    <View style={styles.container}><StatusBar barStyle="dark-content"/>
      <Text style={styles.title}>Ride history</Text>
      <Text style={styles.description}>Saved rides on this phone, newest first. Tap a ride to view its details.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.buttons}>
        <Button title={closeLabel} onPress={onClose} />
        <Button title="Refresh" onPress={() => void refresh()} disabled={refreshing} />
      </View>
      <Button color="#176747" title="Cloud Backup & Restore" onPress={onOpenCloud} />
      <FlatList
        data={rides}
        keyExtractor={ride => ride.id}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        contentContainerStyle={styles.list}
        ListHeaderComponent={<View style={styles.activity}>
          <Text style={styles.activityTitle}>Your activity</Text>
          <Text style={styles.description}>Saved rides on this phone · calendar periods start in your phone's time zone. Weeks start Monday.</Text>
          <View style={styles.periods}>{periods.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: period === option.value }} onPress={() => setPeriod(option.value)} style={[styles.period, period === option.value && styles.periodSelected]}><Text style={[styles.periodText, period === option.value && styles.periodTextSelected]}>{option.label}</Text></Pressable>)}</View>
          {refreshing && !rides.length ? <Text style={styles.description}>Loading activity…</Text> : error ? <Text style={styles.error}>Activity may be incomplete. Refresh to try again.</Text> : <>
            <Text style={styles.activityNumber}>{activity.distanceKm.toFixed(2)} km</Text>
            <Text style={styles.description}>{activity.count} saved {activity.count === 1 ? 'ride' : 'rides'} · recorded distance</Text>
            {activity.unavailableDistances > 0 ? <Text style={styles.error}>{activity.unavailableDistances} ride(s) have unavailable distance and are excluded from the total.</Text> : null}
          </>}
          <Text style={styles.description}>Cloud-only rides are not included. GPS gaps can make distance incomplete.</Text>
        </View>}
        ListEmptyComponent={<Text style={styles.description}>{refreshing ? 'Loading rides…' : error ? 'Your rides could not be loaded.' : 'No saved rides yet. Finish a ride and choose Save Ride Locally to see it here.'}</Text>}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button"
            accessibilityLabel={`Open ride from ${new Date(item.startedAt ?? item.createdAt).toLocaleString()}, ${item.metrics.distanceKm.toFixed(2)} kilometres`}
            onPress={() => onOpenRide(item)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <Text style={styles.date}>{new Date(item.startedAt ?? item.createdAt).toLocaleString()}</Text>
            {item.title ? <Text style={styles.date}>{item.title}</Text> : null}
            <Text>Bicycle: {item.bikeName ?? (item.bikeId ? "Linked bicycle" : "Not assigned")}</Text>
            <Text style={styles.distance}>{item.metrics.distanceKm.toFixed(2)} km</Text>
            <Text style={styles.description}>{item.distanceMethod === 'segments_v2' ? 'Recorded distance • breaks excluded' : 'Legacy distance estimate'}</Text>
            <Text style={styles.description}>{Math.round(item.metrics.durationSec / 60)} min elapsed • {item.restoration?.kind==='summary'?item.restoration.sourcePointCount:item.points.length} GPS points{item.restoration?.kind==='summary'?' · Cloud summary':''}</Text>
            <Text style={item.syncState === 'failed' ? styles.error : styles.status}>
              {item.syncState === 'synced' ? 'Synced' : item.syncState === 'failed' ? 'Sync failed — open for details' : item.syncState === 'syncing' ? 'Sync in progress' : 'Saved on phone • awaiting sync'}
            </Text>
            {item.points.length < 2 && !item.restoredRoute ? <Text style={styles.error}>Too few GPS points for a route.</Text> : null}
            <Text style={styles.open}>View ride →</Text>
          </Pressable>
        )}
      />
    </View>
  )
}
const styles = StyleSheet.create({
  activity: { borderWidth: 1, borderColor: '#dce6df', borderRadius: 12, padding: 16, marginBottom: 16, gap: 8 },
  activityTitle: { color: '#172922', fontSize: 20, fontWeight: '700' },
  activityNumber: { color: '#176747', fontSize: 28, fontWeight: '700' },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  period: { minHeight: 48, minWidth: 65, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#dce6df', justifyContent: 'center', alignItems: 'center' },
  periodSelected: { backgroundColor: '#176747', borderColor: '#176747' },
  periodText: { color: '#172922', fontWeight: '600' },
  periodTextSelected: { color: '#fff' },
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 24, paddingTop: 36, paddingBottom: 20 },
  title: { fontSize: 30, fontWeight: '700', color: '#172922', marginBottom: 8 },
  description: { color: '#555', lineHeight: 21 },
  buttons: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 16 },
  list: { paddingBottom: 24 },
  card: { borderWidth: 1, borderColor: '#dce6df', borderRadius: 12, padding: 16, marginBottom: 12, gap: 6 },
  pressed: { backgroundColor: '#edf5f0' },
  date: { color: '#172922', fontWeight: '600' },
  distance: { color: '#172922', fontSize: 26, fontWeight: '700' },
  status: { color: '#315c46' },
  error: { color: '#8a1c1c', lineHeight: 20 },
  open: { color: '#157a52', fontWeight: '600', marginTop: 4 }
})
