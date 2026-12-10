import { useState } from 'react'
import { Alert, Button, StyleSheet, Text, TextInput, View } from 'react-native'
import { signInWithEmail, signUpWithEmail } from '../../services/auth/auth'

export function AuthScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  async function signIn() {
    try {
      setLoading(true)
      await signInWithEmail(email.trim(), password)
    } catch (error) {
      Alert.alert('Sign in failed', error instanceof Error ? error.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  async function signUp() {
    try {
      setLoading(true)
      await signUpWithEmail(email.trim(), password)
      Alert.alert('Account created', 'Check your email if confirmation is enabled.')
    } catch (error) {
      Alert.alert('Sign up failed', error instanceof Error ? error.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Cycle Bud</Text>
      <Text style={styles.subtitle}>v0.7.4-alpha.15</Text>
      <TextInput
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />
      <TextInput
        placeholder="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />
      <Button title={loading ? 'Working…' : 'Sign In'} onPress={signIn} disabled={loading} />
      <View style={styles.spacer} />
      <Button title="Create Account" onPress={signUp} disabled={loading} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24 },
  title: { fontSize: 36, fontWeight: '700', textAlign: 'center' },
  subtitle: { textAlign: 'center', marginBottom: 32, color: '#666' },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 12, marginBottom: 12 },
  spacer: { height: 12 }
})
