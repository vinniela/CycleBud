const { execFileSync } = require('node:child_process')
const path = require('node:path')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const root = path.resolve(__dirname, '..')
const cli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin', 'cli')
const output = execFileSync(process.execPath, [cli, 'config', '--type', 'introspect', '--json'], {
  cwd: root, encoding: 'utf8', env: { ...process.env, CI: '1', EXPO_OFFLINE: '1' },
  stdio: ['ignore', 'pipe', 'inherit']
})
const config = JSON.parse(output)
const manifest = config._internal.modResults.android.manifest.manifest
const permissions = new Set(manifest['uses-permission'].filter(item => item.$['tools:node'] !== 'remove').map(item => item.$['android:name']))
for (const name of ['ACCESS_FINE_LOCATION', 'ACCESS_BACKGROUND_LOCATION', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION', 'RECEIVE_BOOT_COMPLETED', 'POST_NOTIFICATIONS']) {
  assert(permissions.has(`android.permission.${name}`), `Missing native permission: ${name}`)
  console.log(`PASS native permission ${name}`)
}
for (const name of ['READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE']) {
  const fullName = `android.permission.${name}`
  assert(!permissions.has(fullName), `Unneeded storage permission still requested: ${name}`)
  assert(manifest['uses-permission'].some(item => item.$['android:name'] === fullName && item.$['tools:node'] === 'remove'), `Missing manifest removal directive: ${name}`)
}
assert.equal(manifest.application[0].$['android:allowBackup'], 'false', 'Unrestricted Android automatic backup must be disabled')
assert.equal(config.android.package, 'ke.cyclebud.mobile')
assert.equal(config.extra.eas.projectId, '973490d7-8c67-4d9b-93f3-6100eca27b86')
const eas = require('../eas.json')
assert.equal(eas.build.preview.android.buildType, 'apk')
assert.equal(eas.build.preview.environment, 'preview')
assert(config._internal.modResults.android.gradleProperties.some(item => item.key === 'AsyncStorage_db_size_in_MB' && item.value === '128'), 'Existing storage limit plugin was lost')
console.log('PASS storage permissions blocked, automatic backup disabled, preview identity/profile and storage limit preserved')
assert.equal(config.icon, './assets/branding/cyclebud-icon.png')
assert.equal(config.android.adaptiveIcon.foregroundImage, config.icon)
assert.equal(config.android.adaptiveIcon.backgroundColor, '#000000')
const splash = config.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen')?.[1]
assert(splash, 'Native splash config plugin must be present')
assert.equal(splash.image, config.icon)
assert.equal(splash.backgroundColor, '#000000')
assert.equal(splash.dark.backgroundColor, '#000000')
const colors = config._internal.modResults.android.colors.resources.color
assert(colors.some(color => color.$.name === 'splashscreen_background' && color._ === '#000000'))
const styles = config._internal.modResults.android.styles.resources.style
const splashTheme = styles.find(style => style.$.name === 'Theme.App.SplashScreen')
assert.equal(splashTheme?.$.parent, 'Theme.SplashScreen')
assert(splashTheme.item.some(item => item.$.name === 'windowSplashScreenAnimatedIcon' && item._ === '@drawable/splashscreen_logo'))
for (const asset of [config.icon, './assets/branding/cyclebud-logo.png']) {
  const bytes = fs.readFileSync(path.join(root, asset))
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Invalid PNG asset: ${asset}`)
  assert.equal(bytes.readUInt32BE(16), bytes.readUInt32BE(20), `Brand artwork must be square: ${asset}`)
  assert(bytes.readUInt32BE(16) >= 1024, `Brand artwork is too small: ${asset}`)
}
console.log('PASS bundled square PNG logo/icon, adaptive icon, black splash theme and generated splash drawable reference')
console.log('Generated Android permission checks passed. Installed APK still requires device testing.')
