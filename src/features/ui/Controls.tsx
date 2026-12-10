import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { palette as c } from './theme'
export function Action({ title, onPress, disabled = false, secondary = false, light = false }: {
  title: string; onPress: () => void; disabled?: boolean; secondary?: boolean; light?: boolean
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, secondary ? styles.secondary : light ? styles.light : styles.primary, { opacity: disabled ? 0.45 : pressed ? 0.78 : 1 }]}>
    <Text style={[styles.actionText, { color: secondary || light ? c.deep : c.white }]}>{title}</Text>
  </Pressable>
}
export function Card({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <View style={[styles.card, dark && styles.dark]}>{children}</View>
}
export function LinkRow({ title, detail, onPress, disabled = false }: {
  title: string; detail: string; onPress: () => void; disabled?: boolean
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title + '. ' + detail} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.row, { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}>
    <View style={styles.rowCopy}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.detail}>{detail}</Text></View>
    <Text accessible={false} style={styles.arrow}>›</Text>
  </Pressable>
}
export const textStyles = StyleSheet.create({
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5, color: c.green },
  title: { fontSize: 32, fontWeight: '700', color: c.ink, lineHeight: 39 },
  heading: { fontSize: 20, fontWeight: '700', color: c.ink },
  body: { fontSize: 15, lineHeight: 23, color: c.muted },
  page: { flexGrow: 1, padding: 20, gap: 18, backgroundColor: c.canvas, paddingBottom: 28 },
  error: { color: c.alert, fontSize: 14, lineHeight: 21 }
})
const styles = StyleSheet.create({
  action: { minHeight: 52, padding: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  primary: { backgroundColor: c.green, borderColor: c.green },
  secondary: { backgroundColor: c.white, borderColor: c.line },
  light: { backgroundColor: c.white, borderColor: c.white },
  actionText: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  card: { backgroundColor: c.white, borderRadius: 20, padding: 20, borderColor: c.line, borderWidth: 1, gap: 13 },
  dark: { backgroundColor: c.deep, borderColor: c.deep },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12, borderBottomWidth: 1, borderBottomColor: c.line },
  rowCopy: { flex: 1, gap: 4 }, rowTitle: { color: c.ink, fontSize: 16, fontWeight: '600' },
  detail: { color: c.muted, fontSize: 13, lineHeight: 19 }, arrow: { color: c.green, fontSize: 28 }
})

