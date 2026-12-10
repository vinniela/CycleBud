import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
export type ProfileDraft = { displayName: string; username: string }
const draftKey=(id:string)=>`@cyclebud/profile-draft/v1/${id}`
export function validateProfile(draft:ProfileDraft):ProfileDraft {
  const displayName=draft.displayName.trim(),username=draft.username.trim().toLowerCase()
  if(!displayName || displayName.length>60)throw Error('Display name must contain 1–60 characters.')
  if(username && !/^[a-z][a-z0-9_]{2,23}$/.test(username))throw Error('Username: 3–24 letters, numbers or underscores; start with a letter.')
  return {displayName,username}
}
export async function readProfileDraft(id:string):Promise<ProfileDraft|null>{
  const raw=await AsyncStorage.getItem(draftKey(id));if(!raw)return null
  const value=JSON.parse(raw)
  return typeof value.displayName==='string'&&typeof value.username==='string'?value:null
}
export async function saveProfileDraft(id:string,value:ProfileDraft){await AsyncStorage.setItem(draftKey(id),JSON.stringify(value))}
export async function discardProfileDraft(id:string){await AsyncStorage.removeItem(draftKey(id))}
export async function loadRiderProfile(id:string):Promise<ProfileDraft|null>{
  const {data,error}=await new NetworkDeadline(12000).run(signal=>supabase.from('profiles').select('display_name,username').eq('id',id).abortSignal(signal).maybeSingle())
  if(error)throw error
  return data?{displayName:data.display_name,username:data.username??''}:null
}
export async function saveRiderProfile(id:string,input:ProfileDraft):Promise<ProfileDraft>{
  const draft=validateProfile(input)
  await saveProfileDraft(id,draft)
  // Read first: a previous timed-out write may already have committed.
  const current=await loadRiderProfile(id)
  if(current?.displayName===draft.displayName && current.username===draft.username){await discardProfileDraft(id);return current}
  const {data,error}=await new NetworkDeadline(12000).run(signal=>supabase.from('profiles').upsert({id,display_name:draft.displayName,username:draft.username||null},{onConflict:'id'}).select('display_name,username').abortSignal(signal).single())
  if(error){if(error.code==='23505')throw Error('That username is already taken. Your draft is kept.');throw error}
  if(!data || data.display_name!==draft.displayName || (data.username??'')!==draft.username)throw Error('Profile save was not confirmed. Your draft is kept; retry to check the server.')
  await discardProfileDraft(id)
  return {displayName:data.display_name,username:data.username??''}
}
