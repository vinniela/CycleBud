import AsyncStorage from '@react-native-async-storage/async-storage'
import * as FileSystem from 'expo-file-system/legacy'
import { AppState, Platform } from 'react-native'
import * as Location from 'expo-location'
import * as Network from 'expo-network'

export type DiagnosticEvent = {
  at: number; runtimeId: string; kind: string; source: string; appState: string
  episode?: string; monitoringState?: string; displacementM?: number; durationMs?: number; intervalMs?: number; alertRequested?: boolean; notificationPresented?: boolean | null
  pointCount?: number; lifecycle?: string; acceptAfter?: number; success?: boolean
  receivedAt?: number; processingStartedAt?: number; saveStartedAt?: number; savedAt?: number
  queueDepth?:number; queueWaitMs?: number; processingMs?: number; saveMs?: number; totalMs?: number
  newestFixAt?: number | null; oldestFixAt?: number | null; fixAgeMs?: number | null
  delivered?: number; accepted?: number; accuracyM?: number | null
  registrationObserved?: boolean | null; servicesEnabled?: boolean | null
  foregroundPermission?: string; backgroundPermission?: string
  gpsAvailable?: boolean; networkProviderAvailable?: boolean; platformVersion?: string
  networkType?: string; networkConnected?: boolean; internetReachable?: boolean; airplaneMode?: boolean | null
  nativeState?:string; nativeServiceObserved?:boolean; nativeReceiptBacklog?:number; nativeStorageFailures?:number; nativeLastFixAt?:number; nativeLastReceiptAt?:number
  snapshotRequestedAt?: number
}
export type DiagnosticJournal = {
  version: 1; eventCount: number; events: DiagnosticEvent[]; interruptions: DiagnosticEvent[]; controlEvents: DiagnosticEvent[]
  maxQueueWaitMs: number; maxSaveMs: number; maxTotalMs: number; journalWriteFailures: number
  lastRuntimeId?:string; runtimeChanges?:number; controlTotal?:number; maxDepth?:number
  firstPersistAck?:number; lastPersistAck?:number; maxPersistInterval?:number; maxCallbackInterval?:number
  lastCallbackAt?: number
}
const runtimeId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const key = (id: string) => `@cyclebud/diagnostics/${id}/v2`
const folder = () => {
  if (!FileSystem.documentDirectory) throw new Error('Diagnostic file storage unavailable')
  return `${FileSystem.documentDirectory}ride-diagnostics/`
}
const file = (id: string) => `${folder()}${encodeURIComponent(id)}.json`
async function readRaw(id: string): Promise<string | null> {
  const uri = file(id)
  if ((await FileSystem.getInfoAsync(uri)).exists) return FileSystem.readAsStringAsync(uri)
  // Legacy evidence stays in the database until a verified file copy exists.
  return AsyncStorage.getItem(key(id))
}
async function writeRaw(id: string, raw: string): Promise<void> {
  await FileSystem.makeDirectoryAsync(folder(), { intermediates: true })
  const uri = file(id), temporary = `${uri}.tmp`
  await FileSystem.writeAsStringAsync(temporary, raw)
  if (await FileSystem.readAsStringAsync(temporary) !== raw) throw new Error('Diagnostic verification failed')
  await FileSystem.moveAsync({ from: temporary, to: uri })
  // Remove only this obsolete diagnostic key; rides and sessions are untouched.
  try { await AsyncStorage.removeItem(key(id)) } catch { /* Retry on next write. */ }
  if (!retentionChecked.has(id)) {
    const names = (await FileSystem.readDirectoryAsync(folder())).filter(name => name.endsWith('.json'))
    const records = await Promise.all(names.map(async name => {
      const info = await FileSystem.getInfoAsync(`${folder()}${name}`)
      return { name, at: info.exists ? info.modificationTime ?? 0 : 0 }
    }))
    records.sort((a, b) => b.at - a.at)
    const keep = new Set([`${encodeURIComponent(id)}.json`, ...records.filter(r => r.name !== `${encodeURIComponent(id)}.json`).slice(0, 19).map(r => r.name)])
    for (const record of records) if (!keep.has(record.name)) await FileSystem.deleteAsync(`${folder()}${record.name}`, { idempotent: true })
    retentionChecked.add(id)
  }
}
const retentionChecked = new Set<string>()
let pending: Promise<unknown> = Promise.resolve()
const failures = new Map<string, number>()
const lastSnapshot = new Map<string, number>()
const empty = (): DiagnosticJournal => ({ version: 1, eventCount: 0, events: [], interruptions: [], controlEvents: [], maxQueueWaitMs: 0, maxSaveMs: 0, maxTotalMs: 0, journalWriteFailures: 0 })

/** Diagnostics use a separate queue and never gate GPS checkpoints or controls. */
export function journalEvent(id: string, event: Omit<DiagnosticEvent, 'runtimeId' | 'appState'> & { appState?: string }): void {
  const entry: DiagnosticEvent = { ...event, runtimeId, appState: event.appState ?? AppState.currentState }
  pending = pending.then(async () => {
    const raw = await readRaw(id)
    const journal: DiagnosticJournal = raw ? JSON.parse(raw) : empty()
    const callbackGap = entry.kind === 'delivery' && journal.lastCallbackAt !== undefined && (entry.receivedAt ?? entry.at) - journal.lastCallbackAt > 15000
    const interrupted = (entry.kind !== 'delivery' && entry.kind!=='native_receipt_checkpoint') || callbackGap || (entry.fixAgeMs ?? 0) > 15000 || (entry.queueWaitMs ?? 0) > 1000 || (entry.totalMs ?? 0) > 1000 || entry.success === false
    const changes:DiagnosticEvent[]=[]
    if(journal.lastRuntimeId!==runtimeId)changes.push({...entry,kind:journal.lastRuntimeId?'js_runtime_recreated':'js_runtime_started',source:'module_instance'})
    if(entry.kind==='delivery'){
      changes.push({...entry,kind:'location_callback_received',source:'js_task_entry'})
      if(callbackGap || (entry.fixAgeMs??0)>=5000)changes.push({...entry,kind:'location_callback_delayed',source:'js_delivery'})
      else if(journal.events.some(e=>e.kind==='location_callback_delayed') && journal.events.filter(e=>['location_callback_delayed','location_callback_recovered'].includes(e.kind)).at(-1)?.kind==='location_callback_delayed' && entry.success && (entry.accepted??0)>0)changes.push({...entry,kind:'location_callback_recovered',source:'fresh_checkpoint'})
    }
    const persist=(entry.kind==='delivery'||entry.kind==='native_receipt_checkpoint')&&entry.success&&(entry.accepted??0)>0?entry.savedAt:undefined
    const control=['interval_start','interval_end','start_failed'].includes(entry.kind)
    const next: DiagnosticJournal = { ...journal, eventCount: journal.eventCount + 1,
      lastRuntimeId:runtimeId,runtimeChanges:(journal.runtimeChanges??0)+(journal.lastRuntimeId && journal.lastRuntimeId!==runtimeId?1:0),
      controlTotal:(journal.controlTotal??(journal.controlEvents??[]).length)+(control?1:0),
      maxDepth:Math.max(journal.maxDepth??0,entry.queueDepth??0),
      firstPersistAck:journal.firstPersistAck??persist,lastPersistAck:persist===undefined?journal.lastPersistAck:Math.max(persist,journal.lastPersistAck??0),
      maxPersistInterval:Math.max(journal.maxPersistInterval??0,persist && journal.lastPersistAck?persist-journal.lastPersistAck:0),
      maxCallbackInterval:Math.max(journal.maxCallbackInterval??0,entry.kind==='delivery'&&journal.lastCallbackAt!==undefined?(entry.receivedAt??entry.at)-journal.lastCallbackAt:0),
      events: [...journal.events,...changes, entry].slice(-40),
      controlEvents: ['interval_start', 'interval_end', 'start_failed'].includes(entry.kind) ? [...(journal.controlEvents ?? []), entry].slice(-80) : journal.controlEvents ?? [],
      interruptions: interrupted || changes.some(e=>e.kind!=='location_callback_received') ? [...journal.interruptions,...changes.filter(e=>e.kind!=='location_callback_received'), entry].slice(-160) : journal.interruptions,
      maxQueueWaitMs: Math.max(journal.maxQueueWaitMs, entry.queueWaitMs ?? 0),
      maxSaveMs: Math.max(journal.maxSaveMs, entry.saveMs ?? 0),
      maxTotalMs: Math.max(journal.maxTotalMs, entry.totalMs ?? 0),
      journalWriteFailures: (journal.journalWriteFailures ?? 0) + (failures.get(id) ?? 0),
      lastCallbackAt: entry.kind === 'delivery' ? entry.receivedAt ?? entry.at : journal.lastCallbackAt }
    await writeRaw(id, JSON.stringify(next))
    failures.delete(id)
  }).catch(() => { failures.set(id, (failures.get(id) ?? 0) + 1) })
}
export async function readDiagnosticJournal(id: string): Promise<DiagnosticJournal | null> {
  // Do not wait on an indefinitely stalled storage operation to open sharing.
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      pending.then(async () => { const raw = await readRaw(id); return raw ? JSON.parse(raw) as DiagnosticJournal : null }),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 3000) })
    ])
  } finally { if (timer) clearTimeout(timer) }
}
export function captureDiagnosticSnapshot(id: string, task: string, source: string, force = false): void {
  const at = Date.now()
  if (!force && at - (lastSnapshot.get(id) ?? 0) < 60000) return
  lastSnapshot.set(id, at)
  const state = AppState.currentState
  void Promise.allSettled([
    Promise.resolve().then(() => Location.hasStartedLocationUpdatesAsync(task)), Promise.resolve().then(() => Location.hasServicesEnabledAsync()),
    Promise.resolve().then(() => Location.getForegroundPermissionsAsync()), Promise.resolve().then(() => Location.getBackgroundPermissionsAsync()), Promise.resolve().then(() => Location.getProviderStatusAsync()),
    Promise.resolve().then(() => Network.getNetworkStateAsync()), Promise.resolve().then(() => Platform.OS === 'android' ? Network.isAirplaneModeEnabledAsync() : null)
  ]).then(([registered, services, foreground, background, provider, network, airplane]) => {
    journalEvent(id, { at: Date.now(), snapshotRequestedAt: at, kind: 'health_snapshot', source, appState: state,
      registrationObserved: registered.status === 'fulfilled' ? registered.value : null,
      servicesEnabled: services.status === 'fulfilled' ? services.value : null,
      foregroundPermission: foreground.status === 'fulfilled' ? foreground.value.status : 'unavailable',
      backgroundPermission: background.status === 'fulfilled' ? background.value.status : 'unavailable',
      gpsAvailable: provider.status === 'fulfilled' ? provider.value.gpsAvailable : undefined,
      networkProviderAvailable: provider.status === 'fulfilled' ? provider.value.networkAvailable : undefined,
      networkType: network.status === 'fulfilled' ? network.value.type : 'unavailable',
      networkConnected: network.status === 'fulfilled' ? network.value.isConnected : undefined,
      internetReachable: network.status === 'fulfilled' ? network.value.isInternetReachable : undefined,
      airplaneMode: airplane.status === 'fulfilled' ? airplane.value : null,
      platformVersion: String(Platform.Version ?? 'unknown') })
  }).catch(() => undefined)
}
