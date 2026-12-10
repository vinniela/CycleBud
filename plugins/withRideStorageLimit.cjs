const { withGradleProperties } = require('expo/config-plugins')
module.exports = config => withGradleProperties(config, mod => {
  mod.modResults = mod.modResults.filter(p => p.key !== 'AsyncStorage_db_size_in_MB')
  mod.modResults.push({ type: 'property', key: 'AsyncStorage_db_size_in_MB', value: '128' })
  return mod
})
