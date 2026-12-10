import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { supabase } from '../supabase/client'

export async function getInitialSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession()
  if(error && (error.status===401||error.status===403))return null
  if (error) throw error
  return data.session
}

export function subscribeToAuth(
  listener: (event: AuthChangeEvent, session: Session | null) => void
) {
  const { data } = supabase.auth.onAuthStateChange(listener)
  return () => data.subscription.unsubscribe()
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export async function signUpWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) throw error
  return data
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

// Read the SDK's existing device-local session; never write another token copy
// or use this path to authorize a backend operation.
export async function offlineStartupSession():Promise<Session|null>{
  const url=process.env.EXPO_PUBLIC_SUPABASE_URL
  if(!url)return null
  const storage=(await import('@react-native-async-storage/async-storage')).default
  let timer:ReturnType<typeof setTimeout>|undefined
  const raw=await Promise.race([storage.getItem('sb-'+new URL(url).hostname.split('.')[0]+'-auth-token'),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Saved session could not be read. Retry startup.')),1500)})]).finally(()=>clearTimeout(timer))
  if(!raw)return null
  const s=JSON.parse(raw) as Partial<Session>
  return typeof s.user?.id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.user.id) && typeof s.access_token==='string' && s.access_token && typeof s.refresh_token==='string' && s.refresh_token ? s as Session:null
}
