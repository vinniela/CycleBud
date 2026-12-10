import { ActivityIndicator, Image, StatusBar, StyleSheet, Text, View } from 'react-native'

// Presentation only: session initialization and ride recovery remain in App.
export function StartupLoadingScreen() {
  return (
    <View style={styles.container} testID="startup-loading">
      <StatusBar barStyle="light-content" />
      <Image
        source={require('../../../assets/branding/cyclebud-logo.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Cycle Bud logo"
        accessibilityIgnoresInvertColors
      />
      <ActivityIndicator size="small" color="#FFD600" accessibilityLabel="Opening Cycle Bud" />
      <Text style={styles.caption} accessibilityLiveRegion="polite">Opening Cycle Bud…</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000000', padding: 24 },
  logo: { width: '100%', maxWidth: 320, aspectRatio: 1, marginBottom: 20 },
  caption: { color: '#D7D7D7', fontSize: 14, marginTop: 16, textAlign: 'center' }
})
