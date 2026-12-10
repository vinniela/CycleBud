import { removeEmptyRide } from '../../services/rides/removeEmptyRide'
import { useEffect, useRef, useState } from 'react'
import { Alert, BackHandler, FlatList, StyleSheet, Text, View } from 'react-native'
import { getSyncQueueSnapshot, stopSyncQueue, subscribeToSyncQueue, syncPendingRides } from '../../services/rides/rideSync'
import { listSyncCandidates, loadLocalRide, holdBulkRetry } from '../../services/rides/localRideStore'
import type { LocalRide } from '../../domain/rides/types'
import { recordingErrorMessage } from '../../services/location/backgroundRideLocation'
import { Action, Card, textStyles as t } from '../ui/Controls'
import { palette as c } from '../ui/theme'
export function SyncQueueScreen({ userId, onClose, onRide }: { userId: string; onClose: () => void; onRide: (ride: LocalRide) => void }) {
  const [queue, setQueue] = useState(getSyncQueueSnapshot(userId))
  const [pending, setPending] = useState<number | null>(null), [message, setMessage] = useState('')
  const [retryOptions,setRetryOptions]=useState<LocalRide[]>([])
  const [refreshKey, setRefreshKey] = useState(0)
  const alive = useRef(false), lock = useRef(false)
  useEffect(() => {
    alive.current = true
    const refresh = () => { void listSyncCandidates(userId,true).then(rows => { if (alive.current) {setPending(rows.filter(r=>!r.bulkRetryPaused).length);setRetryOptions(rows.filter(r=>r.syncState==='failed'||r.points.length===0))} }).catch(error => { if (alive.current) setMessage(recordingErrorMessage(error)) }) }
    const off = subscribeToSyncQueue(() => { const next = getSyncQueueSnapshot(userId); if (alive.current) { setQueue(next); if (!next.busy) refresh() } })
    setQueue(getSyncQueueSnapshot(userId)); refresh()
    return () => { alive.current = false; off() }
  }, [userId, refreshKey])
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true })
    return () => sub.remove()
  }, [onClose])
  const run = async () => {
    if (lock.current) return
    lock.current = true; setMessage('')
    try { await syncPendingRides(userId) }
    catch (error) { if (alive.current) setMessage(recordingErrorMessage(error)) }
    finally { lock.current = false }
  }
  const toggle=async(r:LocalRide)=>{
    if(lock.current||getSyncQueueSnapshot(userId).busy)return
    lock.current=true
    try{await holdBulkRetry(userId,r.id,!r.bulkRetryPaused);if(alive.current){setMessage(r.bulkRetryPaused?'Ride returned to bulk sync.':'Bulk retry paused. Your ride is still in History.');setRefreshKey(k=>k+1)}}
    catch(e){if(alive.current)setMessage(recordingErrorMessage(e))}finally{lock.current=false}
  }
  const removeEmpty=(ride:LocalRide)=>Alert.alert('Remove empty local ride?', 'This removes an unsynced ride only after checking native storage. Synced rides remain in History.',[
    {text:'Keep ride',style:'cancel'}, {text:'Remove empty ride',style:'destructive',onPress:()=>{void (async()=>{
      if(lock.current)return;lock.current=true
      try{await removeEmptyRide(userId,ride.id);if(alive.current){setMessage('Empty local ride removed.');setRefreshKey(k=>k+1)}}
      catch(e){if(alive.current)setMessage(recordingErrorMessage(e))}finally{lock.current=false}
    })()}}
  ])
  const open = async (id: string) => {
    try {
      const ride = await loadLocalRide(id)
      if (!ride || ride.userId !== userId) throw new Error('This ride could not be opened on this account.')
      if (alive.current) onRide(ride)
    } catch (error) { if (alive.current) setMessage(recordingErrorMessage(error)) }
  }
  const done = queue.synced + queue.failed
  return <FlatList data={queue.items} keyExtractor={item => item.rideId} contentContainerStyle={t.page}
    ListHeaderComponent={<View style={styles.header}>
      <Text style={t.eyebrow}>SAVED ON YOUR PHONE</Text><Text style={t.title}>Sync & Backup</Text>
      {retryOptions.map(r=><Card key={r.id}><Text style={t.heading}>{r.title||'Saved ride'} · {new Date(r.startedAt??r.createdAt).toLocaleDateString()}</Text><Text style={t.body}>{r.bulkRetryPaused?'Kept on this phone; skipped during bulk sync.':'Backup failed. You can keep the ride on this phone without retrying each batch.'}</Text><Action secondary disabled={queue.busy} title={r.bulkRetryPaused?'Include in bulk sync':'Pause bulk retry'} onPress={()=>void toggle(r)}/>{r.points.length===0?<Action secondary disabled={queue.busy} title="Review empty ride removal" onPress={()=>removeEmpty(r)}/>:null}</Card>)}
      <Text style={t.body}>Each ride is checked separately. A failed ride stays available for retry while the next ride continues.</Text>
      <Card>
        <Text accessibilityLiveRegion="polite" style={t.heading}>{queue.busy ? queue.stopRequested ? 'Finishing the current ride…' : queue.attempted === 0 ? 'Preparing saved rides…' : 'Synchronizing ride ' + queue.attempted + ' of ' + queue.total
          : queue.stoppedReason === 'offline' ? 'Waiting for a connection'
          : queue.stoppedReason === 'cancelled' ? 'Sync stopped safely'
          : queue.total ? 'Sync pass complete' : 'Ready to back up'}</Text>
        <Text style={t.body}>{queue.synced} synced · {queue.failed} failed · {queue.remaining} not attempted</Text>
        {queue.total > 0 ? <Text style={t.body}>{done} of {queue.total} rides processed</Text> : null}
        {queue.total > 0 ? <View accessibilityRole="progressbar" accessibilityLabel="Rides processed"
          accessibilityValue={{ min: 0, max: queue.total, now: done }} style={styles.track}>
          <View style={[styles.fill, { width: ((done / queue.total * 100) + '%') as `${number}%`, backgroundColor: queue.failed ? c.alert : c.green }]} /></View> : null}
        <Text style={t.body}>{pending === null ? 'Checking pending rides…' : pending + ' ride(s) still need sync confirmation.'}</Text>
        {queue.stoppedReason === 'offline' && !queue.busy ? <Text style={t.body}>Connect data or Wi-Fi and retry. Unattempted rides have kept their previous state.</Text> : null}
        {queue.busy ? <><Text style={t.body}>You can browse the app. Each ride has a 25-second network deadline. Leaving this screen does not cancel the batch.</Text>
          <Action secondary title={queue.stopRequested ? 'Stop requested' : 'Stop After Current Ride'} disabled={queue.stopRequested} onPress={() => stopSyncQueue(userId)} /></>
          : <Action title={queue.failed ? 'Retry Pending & Failed Rides' : 'Sync Saved Rides'} disabled={pending === null || pending === 0} onPress={() => void run()} />}
      </Card>
      {message || queue.error ? <Text accessibilityLiveRegion="polite" style={t.error}>{message || queue.error}</Text> : null}
      {message && !queue.busy ? <Action secondary title="Refresh Saved Rides" onPress={() => { setMessage(''); setRefreshKey(value => value + 1) }} /> : null}
      <Action secondary title="Back to Profile" onPress={onClose} />
      <Text style={t.heading}>Results from this pass</Text>
      {!queue.items.length ? <Text style={t.body}>Per-ride results appear here. Previously synchronized rides are not uploaded again.</Text> : null}
    </View>}
    renderItem={({ item }) => <View style={styles.result}>
      <Text style={[t.eyebrow, item.status === 'failed' && t.error]}>{item.status === 'synced' ? 'SYNCED' : 'NOT CONFIRMED · KEPT ON PHONE'}</Text>
      <Text style={t.heading}>{item.title}</Text><Text style={t.body}>{new Date(item.startedAt).toLocaleString()}</Text>
      {item.error ? <Text selectable style={t.error}>{item.error}</Text> : null}
      <Action secondary title="Open Ride" onPress={() => void open(item.rideId)} />
    </View>} />
}
const styles = StyleSheet.create({ header: { gap: 16, marginBottom: 16 }, track: { height: 8, borderRadius: 4, backgroundColor: c.mist, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: c.green }, result: { backgroundColor: c.white, borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 18, gap: 10, marginBottom: 14 } })

