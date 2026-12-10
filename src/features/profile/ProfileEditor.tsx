import { useEffect,useRef,useState } from 'react'
import { Alert,BackHandler,Modal,Platform,StatusBar,ScrollView,Text,TextInput,View } from 'react-native'
import { Action,Card,textStyles as t } from '../ui/Controls'
import { loadRiderProfile,readProfileDraft,saveProfileDraft,discardProfileDraft,saveRiderProfile,type ProfileDraft } from '../../services/profile/riderProfile'
export function ProfileEditor({userId,onIdentity}:{userId:string;onIdentity:(value:ProfileDraft)=>void}){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState<ProfileDraft>({displayName:'',username:''}),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const alive=useRef(false),lock=useRef(false),dirty=useRef(false)
 useEffect(()=>{alive.current=true;let current=true
  void Promise.allSettled([loadRiderProfile(userId),readProfileDraft(userId)]).then(([remote,local])=>{
   if(!current)return
   if(remote.status==='fulfilled'&&remote.value)onIdentity(remote.value)
   if(!dirty.current){
   if(local.status==='fulfilled'&&local.value){setDraft(local.value);setMessage('Unsaved draft restored. Username is not reserved.');dirty.current=true}
   else if(remote.status==='fulfilled'&&remote.value)setDraft(remote.value)
   }
   if(remote.status==='rejected')setMessage('Profile could not be loaded. Check your connection. You can save a draft; it will not reserve a username.')
  });return()=>{current=false;alive.current=false}
 },[userId])
 const run=async(work:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await work()}catch(e){if(alive.current)setMessage(e instanceof Error?e.message:'Save not confirmed. Retry.')}finally{lock.current=false;if(alive.current)setBusy(false)}}
 const leave=()=>{if(lock.current)return;if(!dirty.current){setEditing(false);return}
  Alert.alert('Keep your profile edits?','A local draft does not change your server profile.',[
   {text:'Keep editing',style:'cancel'},
   {text:'Save draft & close',onPress:()=>void run(async()=>{await saveProfileDraft(userId,draft);if(alive.current){dirty.current=false;setEditing(false);setMessage('Draft saved on this phone.')}})},
   {text:'Discard edits',style:'destructive',onPress:()=>void run(async()=>{await discardProfileDraft(userId);const value=await loadRiderProfile(userId);if(alive.current){setDraft(value??{displayName:'',username:''});dirty.current=false;setEditing(false);setMessage('Edits discarded.')}})}
  ])
 }
 useEffect(()=>{if(!editing)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{leave();return true});return()=>sub.remove()},[editing,draft,busy])
 const change=(key:keyof ProfileDraft,value:string)=>{dirty.current=true;setDraft(d=>({...d,[key]:value}))}
 return <Card><Text style={t.heading}>Your rider identity</Text>
 {editing?<Modal visible onRequestClose={leave} animationType="slide"><ScrollView contentContainerStyle={[t.page,{paddingTop:Platform.OS==='android'?(StatusBar.currentHeight??24)+20:48,paddingBottom:48}]}><Text style={t.eyebrow}>YOUR RIDER IDENTITY</Text><Text style={t.title}>Make it yours.</Text><Text style={t.body}>Your display name and username help identify you. Editing them does not publish your journeys.</Text><View style={{gap:16}}><Text style={t.body}>Display name</Text><TextInput accessibilityLabel="Display name" value={draft.displayName} maxLength={60} editable={!busy} onChangeText={v=>change('displayName',v)} style={{borderWidth:1,borderColor:'#8a9485',borderRadius:12,padding:14}}/>
 <Text style={t.body}>Username · optional</Text><TextInput accessibilityLabel="Username" autoCapitalize="none" autoCorrect={false} value={draft.username} maxLength={24} editable={!busy} onChangeText={v=>change('username',v)} style={{borderWidth:1,borderColor:'#8a9485',borderRadius:12,padding:14}}/>
 <Text style={t.body}>3–24 characters. Letters, numbers and underscores; start with a letter. Availability is confirmed only when saved online.</Text>
 <Action title={busy?'Checking / saving…':'Save profile online'} disabled={busy} onPress={()=>void run(async()=>{const value=await saveRiderProfile(userId,draft);if(alive.current){onIdentity(value);setDraft(value);dirty.current=false;setEditing(false);setMessage('Profile saved.')}})}/>
 <Action secondary title="Close editor" disabled={busy} onPress={leave}/>{message?<Text style={t.body}>{message}</Text>:null}</View></ScrollView></Modal>:<Action secondary title="Edit rider profile" onPress={()=>setEditing(true)}/>}
 {message?<Text accessibilityLiveRegion="polite" style={t.body}>{message}</Text>:null}
 </Card>
}
