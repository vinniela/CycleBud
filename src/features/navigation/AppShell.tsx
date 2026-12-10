import type { ReactNode } from 'react'
import { Image, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { RootSection } from '../../domain/navigation/appView'
import { palette as c } from '../ui/theme'
type Tab = 'home' | 'explore' | 'ride' | 'community' | 'market'
const tabs: { key: Tab; label: string; mark: string }[] = [
  { key: 'home', label: 'Home', mark: '⌂' }, { key: 'explore', label: 'Explore', mark: '◎' },
  { key: 'ride', label: 'Ride', mark: '+' }, { key: 'community', label: 'Community', mark: '○' },
  { key: 'market', label: 'Market', mark: '▱' }
]
export function AppShell({ section, onSection, onRide, onProfile, children }: {
  section: RootSection; onSection: (section: RootSection) => void; onRide: () => void; onProfile: () => void; children: ReactNode
}) {
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.shell}>
    <StatusBar barStyle="dark-content" />
    <View style={styles.header}>
      <View style={styles.brand}><Image accessible={false} style={styles.logo} resizeMode="contain" source={require('../../../assets/branding/cyclebud-icon.png')} /><Text style={styles.brandText}>Cycle Bud</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Open Profile" accessibilityState={{ selected: section === 'profile' }}
        onPress={onProfile} style={styles.profile}><Text style={styles.profileText}>Profile</Text></Pressable>
    </View>
    <View style={styles.body}>{children}</View>
    <View style={styles.tabs} accessibilityRole="tablist">
      {tabs.map(tab => <Pressable key={tab.key} accessibilityRole="tab"
        accessibilityLabel={tab.label + (tab.key === 'community' || tab.key === 'market' ? ', not yet available' : '')}
        accessibilityState={{ selected: section === tab.key }} onPress={() => tab.key === 'ride' ? onRide() : onSection(tab.key)}
        style={({ pressed }) => [styles.tab, tab.key === 'community' && styles.communityTab, tab.key === 'ride' && styles.rideTab, { opacity: pressed ? 0.7 : 1 }]}>
        <Text accessible={false} style={[styles.glyph, tab.key === 'ride' && styles.rideGlyph, section === tab.key && styles.selected]}>{tab.mark}</Text>
        <Text style={[styles.label, section === tab.key && styles.selected, tab.key === 'ride' && styles.rideLabel]}>{tab.label}</Text>
      </Pressable>)}
    </View>
  </SafeAreaView>
}
const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: c.canvas }, header: { paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 }, logo: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: c.white, fontSize: 12, fontWeight: '700' }, brandText: { fontSize: 19, fontWeight: '700', color: c.ink },
  profile: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.white },
  profileText: { color: c.deep, fontWeight: '600', fontSize: 14 }, body: { flex: 1, minHeight: 0 },
  tabs: { flexDirection: 'row', backgroundColor: c.white, borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 8, paddingTop: 9, paddingBottom: 8, gap: 2 },
  tab: { flex: 1, minHeight: 66, justifyContent: 'center', alignItems: 'center', gap: 3, paddingHorizontal: 2, paddingVertical: 6, borderRadius: 16 },
  rideTab: { backgroundColor: c.green }, glyph: { fontSize: 25, color: c.muted, fontWeight: '500' },
  communityTab: { flex: 1.2 },
  rideGlyph: { color: c.white, fontSize: 29 }, label: { fontSize: 12, color: c.muted, textAlign: 'center' },
  rideLabel: { color: c.white, fontWeight: '700' }, selected: { color: c.green, fontWeight: '700' }
})

