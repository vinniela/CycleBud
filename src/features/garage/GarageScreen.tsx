import { useGarageDrafts } from './useGarageDrafts'
import { useEffect, useRef, useState } from 'react'
import { Alert, StatusBar, BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { DateField } from '../ui/DateField'
import { MaintenanceScreen } from './MaintenanceScreen'
import { ComponentScreen } from './ComponentScreen'
import { Action, Card, textStyles as t } from '../ui/Controls'
import { palette as c } from '../ui/theme'
import { bikeDraft, isRetired } from '../../domain/garage/bikeProfile'
import { createRideId } from '../../domain/rides/id'
import { garageAsOfLabel, garageStatus, garageTotalsLabel } from '../../domain/garage/garagePresentation'
import { loadRiderPreferences, updateRiderPreferences } from '../../services/garage/riderPreferences'
import {
  BIKE_TYPES, cacheSavedBike, fetchGarage, loadCachedGarage, saveBike, setBikeRetired,
  type Bike, type BikeDraft, type GarageResult
} from '../../services/garage/garage'
import { recordingErrorMessage } from '../../services/location/backgroundRideLocation'

export function GarageScreen({ userId, choosing, onChoose, onClose, closeLabel = 'Back to Home', onRetired }: {
  userId: string; choosing: boolean; onChoose: (bike: Bike | null) => void; onClose: () => void; closeLabel?: string; onRetired?: (bikeId: string) => void
}) {
  const [primaryId, setPrimaryId] = useState<string | null>(null)
  const [garage, setGarage] = useState<GarageResult | null>(null)
  const drafts=useGarageDrafts<BikeDraft>(userId,'bicycles')
  const {draft,setDraft}=drafts
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [componentMode, setComponentMode] = useState(false)
  const [maintenanceMode, setMaintenanceMode] = useState(false)
  const [showRetired, setShowRetired] = useState(false)
  const [status, setStatus] = useState('Loading your garage…')
  const [ownershipOpen,setOwnershipOpen]=useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const alive = useRef(true)
  const chosen = useRef(false)
  const generation = useRef(0)
  const preferenceGeneration = useRef(0)
  const bikes = garage?.bikes ?? []
  const selected = bikes.find(b => b.id === selectedId) ?? null
  const visibleBikes = bikes.filter(b => (showRetired && !choosing) || !isRetired(b))
  const canUpdate = (ticket: number) => alive.current && !chosen.current && ticket === generation.current

  const refresh = async () => {
    if (lock.current || chosen.current) return
    const ticket = ++generation.current
    lock.current = true
    setBusy(true)
    setStatus('Checking for updates… Cached bicycles can be used offline.')
    try {
      const cached = await loadCachedGarage(userId).catch(() => null)
      if (!canUpdate(ticket)) return
      if (cached) setGarage(current => current ?? {
        ...cached, activitySource: cached.activity ? 'cached' : 'unavailable',
        profileError: null, activityError: null, cacheWarning: false
      })
      const data = await fetchGarage(userId)
      if (!canUpdate(ticket)) return
      setGarage(data)
      setStatus(garageStatus(data))
    } catch (error) {
      if (canUpdate(ticket)) setStatus('Could not refresh: ' + recordingErrorMessage(error) + '. Existing bicycles and confirmed totals were kept.')
    } finally {
      lock.current = false
      if (canUpdate(ticket)) setBusy(false)
    }
  }
  useEffect(() => {
    alive.current = true
    const preferenceTicket = ++preferenceGeneration.current
    void loadRiderPreferences(userId).then(p => {
      if (alive.current && preferenceTicket === preferenceGeneration.current) setPrimaryId(p.primaryBikeId)
    }).catch(error => {
      if (alive.current) setStatus('Primary bicycle preference unavailable: ' + recordingErrorMessage(error))
    })
    void refresh()
    return () => { alive.current = false; generation.current++; preferenceGeneration.current++ }
  }, [userId])

  const save = async () => {
    if (!draft || lock.current || chosen.current) return
    const ticket = ++generation.current
    lock.current = true
    setBusy(true)
    setStatus('Saving bicycle…')
    try {
      await drafts.persist(draft)
      const bike = await saveBike(userId, draft)
      let cached = true
      try { await cacheSavedBike(userId, bike) } catch { cached = false }
      if (!canUpdate(ticket)) return
      setGarage(current => ({
        bikes: [...(current?.bikes ?? []).filter(b => b.id !== bike.id), bike],
        activity: current?.activity ?? null, activityAsOf: current?.activityAsOf ?? null,
        activitySource: current?.activitySource ?? 'unavailable',
        profileError: current?.profileError ?? null, activityError: current?.activityError ?? null,
        cacheWarning: !cached
      }))
      let draftCleared=true
      try {await drafts.finish(draft)} catch {draftCleared=false}
      if(!canUpdate(ticket))return
      if(!draftCleared){setStatus('Bicycle saved online. Draft cleanup failed; keep this form and retry.');return}
      setSelectedId(bike.id)
      setStatus(cached ? 'Bicycle saved and available offline. Refresh Garage to update synced totals.' :
        'Bicycle saved online, but the offline copy failed. Refresh while online before leaving.')
    } catch (error) {
      if (canUpdate(ticket)) setStatus('Save not confirmed: ' + recordingErrorMessage(error) + '. Your local draft is retained if its storage write succeeded. Retry when online.')
    } finally {
      lock.current = false
      if (canUpdate(ticket)) setBusy(false)
    }
  }
  const makePrimary = async (bike: Bike) => {
    if (lock.current || chosen.current || draft || isRetired(bike)) return
    const ticket = ++generation.current
    preferenceGeneration.current++
    lock.current = true
    setBusy(true)
    try {
      await cacheSavedBike(userId, bike)
      await updateRiderPreferences(userId, { primaryBikeId: bike.id, usePrimary: true })
      if (canUpdate(ticket)) {
        setPrimaryId(bike.id)
        setStatus('Primary bicycle saved for this account on this phone.')
      }
    } catch (error) {
      if (canUpdate(ticket)) setStatus('Primary bicycle was not changed: ' + recordingErrorMessage(error))
    } finally {
      lock.current = false
      if (canUpdate(ticket)) setBusy(false)
    }
  }
  const leave = () => {
    if (chosen.current || (lock.current && (draft || selectedId))) return
    if (draft) {lock.current=true;setBusy(true);void drafts.keep().catch(()=>{if(alive.current)setStatus('Draft could not be saved. Keep this screen open and retry Back.')}).finally(()=>{lock.current=false;if(alive.current)setBusy(false)})}
    else if (selectedId) setSelectedId(null)
    else onClose()
  }
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true })
    return () => handler.remove()
  }, [draft, selectedId, onClose])
  const choose = (bike: Bike | null) => {
    if (chosen.current || draft || (bike && isRetired(bike))) return
    chosen.current = true
    generation.current++
    onChoose(bike)
  }
  const changeRetirement = async (bike: Bike, retired: boolean) => {
    if (lock.current || chosen.current) return
    const ticket = ++generation.current
    lock.current = true; setBusy(true); setStatus(retired ? 'Retiring bicycle…' : 'Restoring bicycle…')
    try {
      const changed = await setBikeRetired(userId, bike.id, retired)
      if (retired && alive.current) onRetired?.(bike.id)
      let cached = true
      try { await cacheSavedBike(userId, changed) } catch { cached = false }
      if (!canUpdate(ticket)) return
      setGarage(current => current ? { ...current, bikes: current.bikes.map(b => b.id === changed.id ? changed : b), cacheWarning: !cached } : current)
      // The account's primary preference may still reference this ID. All new-ride reads exclude retired bikes.
      setStatus((retired ? 'Bicycle retired. Its rides and recorded mileage are kept.' : 'Bicycle restored to your active garage.') +
        (cached ? '' : ' Offline copy failed: refresh successfully before restarting the app or selecting a bicycle offline.'))
    } catch (error) {
      if (canUpdate(ticket)) setStatus('Status change not confirmed: ' + recordingErrorMessage(error) + '. Refresh Garage or retry the same action.')
    } finally {
      lock.current = false; if (canUpdate(ticket)) setBusy(false)
    }
  }
  const confirmRetirement = (bike: Bike) => Alert.alert('Retire ' + bike.name + '?',
    'This removes it from new-ride selection. Its rides and recorded mileage stay available. You can restore it later.', [
      { text: 'Keep Active', style: 'cancel' },
      { text: 'Retire Bicycle', onPress: () => void changeRetirement(bike, true) }
    ])
  const beginEdit = (bike: Bike) => { if (!lock.current && drafts.ready) setDraft(drafts.rows.find(e=>e.value.id===bike.id)?.value??bikeDraft(bike)) }
  const newBike = () => {
    if (lock.current || !drafts.ready) return
    setSelectedId(null)
    setDraft({ id: createRideId(), name: '', type: 'other', brand: '', model: '', notes: '', frameIdentifier: '', ownershipDate: '' })
  }
  const field = (label: string, key: 'name' | 'brand' | 'model' | 'notes' | 'frameIdentifier' | 'ownershipDate', max: number) =>
    key === 'ownershipDate' ? <DateField label={label} value={draft?.ownershipDate??''} disabled={busy} onChange={value=>setDraft(current=>current?{...current,ownershipDate:value}:current)} /> : <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label}
      style={[styles.input, key === 'notes' && styles.notes]} value={draft?.[key] ?? ''} maxLength={max} editable={!busy}
      multiline={key === 'notes'} autoCapitalize='sentences'
      onChangeText={value => setDraft(current => current ? { ...current, [key]: value } : current)} /></View>
  const mileage = (bike: Bike) => {
    const totals = garage?.activity?.find(a => a.bikeId === bike.id)
    return <View style={styles.field}>
      {totals ? <><Text style={styles.total}>{totals.distanceKm.toFixed(2)} km</Text><Text style={t.body}>{totals.rideCount} completed cloud rides</Text></>
        : <Text style={t.body}>{garageTotalsLabel(undefined)}</Text>}
      <Text style={t.body}>{garageAsOfLabel(garage?.activitySource ?? 'unavailable', garage?.activityAsOf ?? null)}</Text>
      <Text style={t.body}>This total comes from online ride records. A ride may appear here while its route is still syncing.</Text>
    </View>
  }
  if (maintenanceMode && selected) return <MaintenanceScreen ownershipDate={selected.ownership_date??null} userId={userId} bikeId={selected.id} bikeName={selected.name} canEdit={!isRetired(selected)} onClose={() => setMaintenanceMode(false)} />
  if (componentMode && selected) return <ComponentScreen userId={userId} bikeId={selected.id} bikeName={selected.name} canEdit={!isRetired(selected)} onClose={() => setComponentMode(false)} />
  return <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.container}>
    <StatusBar barStyle="dark-content" />
    <Text style={t.eyebrow}>CYCLE BUD / GARAGE</Text>
    <Text style={t.title}>{draft ? 'Bicycle details' : selected ? selected.name : choosing ? 'Choose your bicycle' : 'My Garage'}</Text>
    <Text accessibilityLiveRegion="polite" style={t.body}>{status}</Text>
    <Text accessibilityLiveRegion="polite" style={t.body}>{drafts.status}</Text>
    {!drafts.ready ? <Action title="Retry draft storage" secondary onPress={()=>void drafts.retry()}/> : null}
    {!draft ? drafts.rows.filter(e=>!selectedId||e.value.id===selectedId).map(entry=><Card key={entry.value.id}>
      <Text style={t.heading}>Continue your draft</Text><Text style={t.body}>{entry.value.name||'New bicycle'} · Not confirmed online</Text>
      <Action title="Continue editing" disabled={busy} onPress={()=>setDraft(entry.value)}/>
      <Action title="Discard draft" secondary disabled={busy} onPress={()=>Alert.alert('Discard draft?','Only unfinished edits will be removed. Your confirmed bicycle stays.',[{text:'Keep draft',style:'cancel'},{text:'Discard draft',style:'destructive',onPress:()=>{void drafts.discard(entry).catch(()=>{if(alive.current)setStatus('Draft could not be removed. Retry.')})}}])}/>
    </Card>) : null}
    {draft ? <>
      <Text style={t.body}>Start with a name and type. Leave anything you do not know blank.</Text>
      <Card>
        {field('Bicycle name', 'name', 80)}
        <Text style={styles.label}>Bicycle type (required): {draft.type}</Text>
        <View style={styles.types}>{BIKE_TYPES.map(type => <Action key={type} secondary={type !== draft.type}
          title={type === draft.type ? '✓ ' + type : type} disabled={busy} onPress={() => setDraft({ ...draft, type })} />)}</View>
        {field('Bicycle brand (optional)', 'brand', 80)}
        {field('Bicycle model (optional)', 'model', 80)}
      </Card>
      <Card>
        <Action title={ownershipOpen ? "Hide ownership details" : "Ownership details · optional"} secondary onPress={()=>setOwnershipOpen(!ownershipOpen)} />
        {ownershipOpen && <>
        {field('Ownership date (optional)', 'ownershipDate', 10)}
        {field('Frame identifier (optional)', 'frameIdentifier', 120)}
        <Text style={t.body}>Only add the frame identifier if you want to keep it in your private bicycle record.</Text>
        {field('Bicycle notes (optional)', 'notes', 2000)}
        </>}
      </Card>
      <Text style={t.body}>Online saving requires internet. Drafts stay on this phone after local save confirmation. An uncertain response keeps your draft for retry.</Text>
      <Text accessibilityLiveRegion="polite" style={t.body}>{status}</Text>
      {!draft.name.trim() && <Text style={t.error}>Enter a bicycle name to enable saving.</Text>}
      <Action title={busy ? "Please wait…" : "Save Bicycle"} disabled={busy || !draft.name.trim()} onPress={() => void save()} />
      <Action title="Cancel Editing" secondary disabled={busy} onPress={leave} />
    </> : selected ? <>
      <Card>
        <View style={styles.identity}><View accessible={false} style={styles.avatar}><Text style={styles.initial}>{selected.name.slice(0, 1).toUpperCase()}</Text></View>
          <View style={styles.identityText}><Text style={t.heading}>{selected.type}</Text><Text style={t.body}>{[selected.brand, selected.model].filter(Boolean).join(' ') || 'Brand and model not recorded'}</Text>
          <Text style={styles.badge}>{isRetired(selected) ? 'Retired' : primaryId === selected.id ? 'Primary · active' : 'Active'}</Text></View></View>
        {mileage(selected)}
      </Card>
      <Card>
        <Text style={t.heading}>Ownership</Text>
        <Text style={t.body}>Ownership date: {selected.ownership_date ?? 'Not recorded'}</Text>
        <Text style={t.body}>Frame identifier: {selected.frame_identifier ?? 'Not recorded'}</Text>
        <Text style={t.body}>{selected.notes || 'No bicycle notes recorded.'}</Text>
        <Action title="Edit Bicycle" secondary disabled={busy} onPress={() => beginEdit(selected)} />
        <Action title="Components" secondary disabled={busy} onPress={() => setComponentMode(true)} />
        <Action title="Maintenance History" secondary disabled={busy} onPress={() => setMaintenanceMode(true)} />
      </Card>
      <Text style={t.body}>Recorded distance is not a lifetime odometer or a service-due estimate. Older rides without a bicycle are not assigned automatically.</Text>
      {!isRetired(selected) ? <>
        <Action title={primaryId === selected.id ? 'Primary Bicycle on This Phone' : 'Set as Primary Bicycle'} secondary
          disabled={busy || primaryId === selected.id} onPress={() => void makePrimary(selected)} />
        {choosing ? <Action title={'Use ' + selected.name} onPress={() => choose(selected)} /> : null}
        <Action title="Retire Bicycle" secondary disabled={busy} onPress={() => confirmRetirement(selected)} />
      </> : <><Text style={t.body}>Retired bicycles keep their history and are hidden from new-ride selection.</Text>
        <Action title="Restore Bicycle" disabled={busy} onPress={() => void changeRetirement(selected, false)} /></>}
    </> : <>
      <Text style={t.body}>{choosing ? 'Select a bicycle or continue without one. Recording begins only when you press Start Ride.' : 'Your bicycles, ownership details and recorded journeys.'}</Text>
      <Action title="Add Bicycle" disabled={busy} onPress={newBike} />
      {!visibleBikes.length ? <Card><Text style={t.heading}>{busy ? 'Loading bicycles…' : bikes.length ? 'No active bicycles' : 'Your garage starts here'}</Text>
        <Text style={t.body}>{garage?.profileError ? 'No active cached bicycles available. Refresh when online to check your garage.' : bikes.length ? 'Show retired bicycles to review or restore one.' : 'Add a bicycle using only its name and type. You can also record rides without a bicycle.'}</Text></Card> : null}
      {visibleBikes.map(bike => <Card key={bike.id}>
        <View style={styles.identity}><View accessible={false} style={styles.avatar}><Text style={styles.initial}>{bike.name.slice(0, 1).toUpperCase()}</Text></View>
          <View style={styles.identityText}><Text style={t.heading}>{bike.name}{primaryId === bike.id && !isRetired(bike) ? ' · Primary' : ''}</Text>
            <Text style={t.body}>{[bike.type, bike.brand, bike.model].filter(Boolean).join(' • ')}</Text>
            <Text style={styles.badge}>{isRetired(bike) ? 'Retired · history retained' : 'Active bicycle'}</Text></View></View>
        {mileage(bike)}
        <Action title={'View ' + bike.name} secondary onPress={() => setSelectedId(bike.id)} />
        {choosing && !isRetired(bike) ? <Action title={'Use ' + bike.name} onPress={() => choose(bike)} /> : null}
      </Card>)}
      {!choosing && bikes.some(isRetired) ? <Action title={showRetired ? 'Hide Retired Bicycles' : 'Show Retired Bicycles'} secondary onPress={() => setShowRetired(!showRetired)} /> : null}
      {choosing ? <Action title="No bicycle" secondary onPress={() => choose(null)} /> : null}
    </>}
    {!draft ? <Action title="Refresh Garage" secondary disabled={busy} onPress={() => void refresh()} /> : null}
    <Action title={draft ? 'Back from Editing' : selected ? 'Back to Garage' : closeLabel} secondary disabled={busy && (!!draft || !!selected)} onPress={leave} />
  </ScrollView>
}
const styles = StyleSheet.create({
  container: { ...t.page, paddingTop: 48 },
  field: { gap: 8 }, label: { color: c.ink, fontSize: 15, fontWeight: '600' },
  total: { fontSize: 22, fontWeight: '700', color: c.deep },
  input: { minHeight: 52, borderColor: c.line, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 16, color: c.ink, backgroundColor: c.white },
  notes: { minHeight: 110, textAlignVertical: 'top' },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 }, identityText: { flex: 1, gap: 5 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.pale, alignItems: 'center', justifyContent: 'center' },
  initial: { color: c.green, fontSize: 25, fontWeight: '700' }, badge: { color: c.green, fontWeight: '600', fontSize: 13 }
})
