import { supabase } from './client'

export async function checkBackend() {
  const [{ data: counties, error }, { data: sessionData }] = await Promise.all([
    supabase.from('counties').select('code, name').limit(47),
    supabase.auth.getSession()
  ])
  if (error) throw error
  return {
    authenticated: Boolean(sessionData.session),
    countyCount: counties?.length ?? 0,
    backendReady: (counties?.length ?? 0) === 47
  }
}
