const assert = require('node:assert/strict')
const fs = require('node:fs'), ts = require('typescript'), Module = require('node:module')
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, f)
require.extensions['.png'] = (m, f) => { m.exports = f }
let slots = [], cursor = 0, effects = [], unmounted = false, sessionPromise
const counters = { session: 0, created: 0, recovered: 0, interactive: 0, unsubscribed: 0, errors: [] }
const stableObserve = { markInteractive() { counters.interactive++ } }
const hooks = {
  useState(value) { const i = cursor++; if (!(i in slots)) slots[i] = value; return [slots[i], next => { assert(!unmounted, 'No late startup state changes after unmount'); slots[i] = typeof next === 'function' ? next(slots[i]) : next }] },
  useEffect(fn, deps) { const i = cursor++, old = slots[i]; if (!old || deps.some((v, j) => v !== old.deps[j])) { old?.cleanup?.(); slots[i] = { deps }; effects.push(() => { slots[i].cleanup = fn() }) } }
}
const original = Module._load
Module._load = function (n, p, m) {
  if (n === 'react') return hooks
  if (n === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) }
  if (n === 'react-native') return { StyleSheet: { create: x => x }, View: 'View', Text: 'Text', Image: 'Image', ActivityIndicator: 'ActivityIndicator', StatusBar: 'StatusBar', AppState: { addEventListener() { return { remove() {} } } } }
  if (n === 'expo-observe') return { ObserveRoot: 'ObserveRoot', Observe: { reportError(error) { counters.errors.push(error.message) } }, useObserve: () => stableObserve }
  if (n === 'expo-notifications') return { async getLastNotificationResponseAsync() { return null }, addNotificationResponseReceivedListener() { return { remove() {} } } }
  if (n.endsWith('/auth/auth')) return { async offlineStartupSession(){return null},getInitialSession() { counters.session++; return sessionPromise }, subscribeToAuth() { return () => { counters.unsubscribed++ } } }
  if (n.endsWith('/localRideStore')) return { async findRecoverableRide() { counters.recovered++; return null }, async loadLocalRide() { return null } }
  if (n.endsWith('/factory')) return { createLocalRide() { counters.created++; throw Error('Startup must never create a ride') } }
  if (n.endsWith('/backgroundRideLocation') || n.endsWith('/riderPreferences') || n.endsWith('/garage/garage') || n.endsWith('/passport/countyAnalysis')) return {}
  if (n.endsWith('/navigation/appView')) return { restoredView: current => current }
  const name = n.split('/').at(-1)
  if (name.endsWith('Screen') && name !== 'StartupLoadingScreen' || name === 'MvpNavigator' || name === 'RecordingSettings') return { [name]: name }
  return original.call(this, n, p, m)
}
const App = require('../App.tsx').default
function expand(node) {
  if (!node || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(expand)
  if (typeof node.type === 'function') return expand(node.type(node.props))
  return { ...node, props: { ...node.props, children: [node.props?.children].flat(Infinity).map(expand) } }
}
function all(node) { return !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(all)] }
function render() { cursor = 0; const tree = expand(App()); for (const effect of effects.splice(0)) effect(); return all(tree) }
function unmount() { for (const slot of slots) slot?.cleanup?.(); unmounted = true }
function reset(promise) { unmount(); slots = []; effects = []; unmounted = false; sessionPromise = promise; Object.assign(counters, { session: 0, created: 0, recovered: 0, interactive: 0, unsubscribed: 0, errors: [] }) }
const settle = () => new Promise(resolve => setImmediate(resolve))
;(async () => {
  let release
  reset(new Promise(resolve => { release = resolve }))
  let nodes = render()
  assert(nodes.some(n => n.props?.testID === 'startup-loading'))
  assert(nodes.some(n => n.type === 'Image' && n.props.source.replace(/\\/g, '/').endsWith('assets/branding/cyclebud-logo.png')))
  assert(nodes.some(n => n.type === 'ActivityIndicator' && n.props.accessibilityLabel === 'Opening Cycle Bud'))
  assert(!nodes.some(n => n.type === 'AuthScreen' || n.type === 'MvpNavigator'))
  assert.equal(counters.created, 0); assert.equal(counters.recovered, 0); assert.equal(counters.interactive, 0)
  release(null); await settle(); nodes = render()
  assert(nodes.some(n => n.type === 'AuthScreen')); assert(!nodes.some(n => n.props?.testID === 'startup-loading'))
  assert.equal(counters.session, 1); assert.equal(counters.interactive, 1); assert.equal(counters.created, 0)
  console.log('PASS local bundled logo during pending session; signed-out startup exits directly without creating a ride')

  reset(Promise.resolve({ user: { id: 'synthetic-owner' } }))
  render(); await settle(); nodes = render(); await settle()
  assert(nodes.some(n => n.type === 'MvpNavigator')); assert.equal(counters.recovered, 1); assert.equal(counters.created, 0)
  console.log('PASS signed-in startup uses the existing navigator and recovery lookup without automatic recording')

  reset(Promise.reject(Error('Sensitive backend detail must not be reported')))
  render(); await settle(); nodes = render()
  assert(nodes.some(n => n.props?.children?.includes('Could not confirm the saved session yet.')))
  assert.deepEqual(counters.errors, ['Startup session initialization failed'])
  assert(!nodes.some(n => n.props?.testID === 'startup-loading'))
  console.log('PASS rejected session initialization exits the loader and reports only the existing generic startup error')

  reset(new Promise(resolve => { release = resolve }))
  render(); unmount(); release({ user: { id: 'late-owner' } }); await settle()
  assert.equal(counters.unsubscribed, 1); assert.equal(counters.created, 0)
  console.log('PASS unmount during initialization cannot update state or create a ride')
})().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => { unmount(); Module._load = original })
