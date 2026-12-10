const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript'), Module = require('node:module')
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, f)
let slots = [], cursor = 0, effects = [], tree, unmounted = false, back, foreground, alerts = []
const base = { id: 'draft', userId: 'owner', lifecycle: 'ready', syncState: 'local', bikeId: 'bike', bikeName: 'Daily commuter', startedAt: null, createdAt: '2026-10-26T06:00:00Z', points: [], metrics: { distanceKm: 0, durationSec: 0, pausedTimeSec: 0, movingTimeSec: 0 }, recordingBreaks: [] }
const data = { current: base, denied: false, gate: null, saveError:false, endError:false, starts: [], permissions: 0, pauses: 0, ends: 0, saves: 0, closes: 0, choices: [], settings: [], readiness: { location: 'Location permissions granted', notifications: 'granted' }, readinessError: null }
const hooks = {
 useState(v) { const i = cursor++; if (!(i in slots)) slots[i] = v; return [slots[i], next => { assert(!unmounted, 'no state updates after unmount'); slots[i] = typeof next === 'function' ? next(slots[i]) : next }] },
 useRef(v) { const i = cursor++; return slots[i] ?? (slots[i] = { current: v }) },
 useMemo(fn, deps) { const i = cursor++, old = slots[i]; if (!old || deps.some((v, j) => v !== old.deps[j])) slots[i] = { deps, value: fn() }; return slots[i].value },
 useEffect(fn, deps) { const i = cursor++, old = slots[i]; if (!old || deps.some((v, j) => v !== old.deps[j])) { old?.cleanup?.(); slots[i] = { deps }; effects.push(() => { slots[i].cleanup = fn() }) } }
}
require.extensions['.png']=(m,f)=>{m.exports=f}
const original = Module._load
Module._load = function (n, p, m) {
 if (n.endsWith('/NavigationPanel')) return {NavigationPanel:'NavigationPanel'}
 if (n === 'react') return hooks
 if (n === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) }
 if (n === 'react-native') return { View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Button: 'Button', Image: 'Image', ActivityIndicator:'ActivityIndicator', StatusBar: { currentHeight: 24 }, StyleSheet: { create: x => x }, Platform: { OS: 'android' }, Alert: { alert(title, message, buttons) { alerts.push({ title, buttons }) } }, AppState: { currentState: 'active', addEventListener(_, f) { foreground = f; return { remove() {} } } }, BackHandler: { addEventListener(_, f) { back = f; return { remove() {} } } } }
 if (n.endsWith('/backgroundRideLocation')) return {
  async readBackgroundRide() { return { ride: data.current, registered: data.current.lifecycle === 'active', acceptAfter: null, error: null } }, subscribeToRideRecording() { return () => {} },
  async requestBackgroundRidePermission() { data.permissions++; if (data.gate) await data.gate; if (data.denied) throw Error('Location permission denied') },
  async startBackgroundRide(seed) { data.starts.push(seed); data.current = { ...seed, lifecycle: 'active' } },
  async pauseBackgroundRide() { data.pauses++; data.current = { ...data.current, lifecycle: 'paused' } },
  async endBackgroundRide() { data.ends++; if(data.endError)throw Error('End not confirmed'); data.current = { ...data.current, lifecycle: 'review' } },
  async saveBackgroundRide() { data.saves++; if(data.saveError)throw Error('Local save not confirmed'); data.current = { ...data.current, lifecycle: 'saved' } },
  async reconcileBackgroundRide() {}, async reconcilePausedReminder() {}, recordingErrorMessage(e) { return e.message }
 }
 if (n.endsWith('/recordingReadiness')) return { async readRecordingReadiness() { if (data.readinessError) throw Error(data.readinessError); return data.readiness }, async notificationAccess() { return 'granted' } }
 if (n.endsWith('/PostRideAnalysis')) return { PostRideAnalysis: 'PostRideAnalysis' }
 if (n.endsWith('/RouteMapScreen')) return { RouteMapScreen: 'RouteMapScreen' }
 if (n.endsWith('/liveSpeed')) return { liveSpeed() { return { kmh: null, label: 'Waiting' } } }
 if (n.endsWith('/recordingHealth')) return { recordingHealth() { return { warning: false, text: 'Waiting' } } }
 if (n.endsWith('/postRideAnalysis')) return { formatDuration: String, postRideAnalysis:()=>({peak:null}) }
 if (n.endsWith('/metrics')) return { calculateRideTiming: r => r.metrics, continuousDistanceKm: () => 0 }
 if (n.endsWith('/routeSegments')) return { prepareRoute: () => ({ segments: [] }) }
 if (n.endsWith('/recordingDiagnostics')) return { recordedGaps: () => [] }
 if (n.endsWith('/rideDiagnosticJournal') || n.endsWith('/rideSync') || n.endsWith('/rideVerification') || n.endsWith('/factory')) return {}
 return original.call(this, n, p, m)
}
const { RideScreen } = require('../src/features/ride/RideScreen.tsx')
const props = { session: { user: { id: 'owner' } }, initialRide: base, onClose() { data.closes++ }, onChooseBike(r) { data.choices.push(r) }, onOpenSettings(r) { data.settings.push(r) } }
function expand(t) { if (!t || typeof t !== 'object') return t; if (Array.isArray(t)) return t.map(expand); if (typeof t.type === 'function') return expand(t.type(t.props)); return { ...t, props: { ...t.props, children: [t.props?.children].flat(Infinity).map(expand) } } }
function render(p = props) { cursor = 0; tree = expand(RideScreen(p)); for (const f of effects.splice(0)) f(); return tree }
function all(t = tree) { if (!t || typeof t !== 'object') return []; return [t, ...[t.props?.children].flat(Infinity).flatMap(c => c == null ? [] : all(c))] }
function text(t = tree) { if (typeof t === 'string' || typeof t === 'number') return String(t); if (!t || typeof t !== 'object') return ''; return [t.props?.children].flat(Infinity).map(c => c == null ? '' : text(c)).join(' ') }
function action(title) { const node = all().find(t => t.props?.title === title || t.props?.accessibilityLabel === title); assert(node, 'action: ' + title); return node.props.onPress }
function unmount() { for (const slot of slots) slot?.cleanup?.(); unmounted = true }
function reset(ride = base) { unmount(); slots = []; effects = []; cursor = 0; unmounted = false; alerts = []; Object.assign(data, { current: ride, denied: false, gate: null, saveError:false, endError:false, starts: [], permissions: 0, pauses: 0, ends: 0, saves: 0, closes: 0, choices: [], settings: [], readiness: { location: 'Location permissions granted', notifications: 'granted' }, readinessError: null }) }
const settle = () => new Promise(r => setImmediate(r))
;(async () => {
 reset(); render({ ...props, autoStart: true }); await settle(); render(props)
 assert.equal(data.permissions, 0); assert.equal(data.starts.length, 0); assert.equal(data.saves, 0)
 assert.match(text(), /Ready to ride\?/); assert.match(text(), /Not recording/); assert.match(text(), /GPS fix not yet checked/); assert.match(text(), /Location permissions granted/)
 action('Change Bicycle')(); assert.equal(data.choices[0].id, base.id); action('Recording Settings')(); assert.equal(data.settings[0].id, base.id); assert.equal(data.starts.length, 0)
 foreground('active'); await settle(); render(); assert.equal(data.starts.length, 0)
 console.log('PASS entering/mounting/foreground/settings/bicycle actions never start; GPS permission is distinct from a fresh fix')
 let release; data.gate = new Promise(r => release = r); const press = action('Start Ride'); press(); press(); render(); assert.equal(data.permissions, 1); assert.equal(back(), true); assert.equal(data.closes, 0); assert.equal(all().find(t => t.props?.accessibilityLabel === 'Starting Ride…').props.disabled, true)
 release(); await settle(); render(); assert.equal(data.starts.length, 1); assert.equal(data.starts[0].bikeId, 'bike'); action('Pause')(); await settle(); render(); assert.equal(data.pauses, 1); action('Resume')(); await settle(); render(); assert.equal(data.starts.length, 2)
 action('End Ride')(); assert.equal(data.ends, 0); alerts.at(-1).buttons[1].onPress(); await settle(); render(); assert.equal(tree.type, 'PostRideAnalysis'); assert.equal(data.saves, 1); assert.equal(data.current.lifecycle, 'saved')
 console.log('PASS explicit Start uses existing controller once; same bicycle/ID survives pause, resume, finish and review/save hand-offs')
 const active={...base,lifecycle:'active'}; reset(active); render({...props,initialRide:active}); await settle();render({...props,initialRide:active});data.endError=true;action('End Ride')();alerts.at(-1).buttons[1].onPress();await settle();render({...props,initialRide:active});assert.equal(data.saves,0);assert.equal(data.current.lifecycle,'active');assert.match(text(),/End not confirmed/)
 reset(active);render({...props,initialRide:active});await settle();render({...props,initialRide:active});data.saveError=true;action('End Ride')();const endConfirm=alerts.at(-1).buttons[1].onPress;endConfirm();endConfirm();await settle();render({...props,initialRide:active});assert.equal(data.ends,1);assert.equal(data.saves,1);assert.equal(data.current.lifecycle,'review');assert.equal(tree.props.busy,false);assert.match(tree.props.message,/Local save not confirmed/);data.saveError=false;tree.props.onSave();await settle();render({...props,initialRide:active});assert.equal(data.current.lifecycle,'saved');assert.equal(data.current.id,base.id);assert.equal(data.ends,1)
 console.log('PASS end failure cannot save; failed finalization retains same ride and retry saves without re-ending; duplicate confirmation is blocked')
 reset(); data.denied = true; render(); await settle(); render(); action('Start Ride')(); await settle(); render(); assert.equal(data.starts.length, 0); assert.match(text(), /Location permission denied/); data.denied = false; action('Start Ride')(); await settle(); render(); assert.equal(data.starts.length, 1)
 reset(); render(); await settle(); render(); data.gate = new Promise(r => release = r); action('Start Ride')(); unmount(); release(); await settle(); assert.equal(data.starts.length, 0)
 console.log('PASS denied permissions leave ready/retry available; leaving during permission wait cannot start or update an unmounted screen')
 const without = { ...base, bikeId: null, bikeName: null }; reset(without); const p = { ...props, initialRide: without }; render(p); await settle(); render(p); assert.match(text(), /No bicycle selected/); action('Start Ride')(); await settle(); render(p); assert.equal(data.starts[0].bikeId, null)
 const paused = { ...base, lifecycle: 'paused' }; reset(paused); render({ ...props, initialRide: paused }); await settle(); render({ ...props, initialRide: paused }); assert.equal(data.starts.length, 0); back(); assert.equal(data.closes, 1); assert.equal(data.ends, 0)
 console.log('PASS no-bicycle start is supported; recovery does not auto-resume and Back does not finish recording')
 for (const state of ['Phone location is off', 'Location permission needed', 'Precise location needs checking', 'Background location permission needed']) {
  reset(); data.readiness = { location: state, notifications: 'denied' }; render(); await settle(); render(); assert.match(text(), new RegExp(state)); assert.match(text(), /notifications are disabled/); assert.match(text(), /GPS fix not yet checked/); assert.equal(data.starts.length, 0)
 }
 reset(); data.readinessError = 'Device settings unavailable'; render(); await settle(); render(); assert.match(text(), /could not be checked/); assert.match(text(), /Device settings unavailable/); assert.equal(data.starts.length, 0)
 console.log('PASS disabled location, denied/approximate/background permissions, notification denial and check failure are reported without claiming GPS readiness')
 reset(); unmount()
})().catch(e => { console.error(e); unmount(); process.exitCode = 1 })
