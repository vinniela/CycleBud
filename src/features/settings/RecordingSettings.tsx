import { loadReminderConfig, saveReminderConfig } from '../../services/reminders/reminderPreferences'
import { prepareReminderAlerts } from '../../services/reminders/reminderAlerts'
import { DEFAULT_REMINDER, type ReminderConfig } from '../../domain/reminders/pauseReminder'
import { findRecoverableRide } from '../../services/rides/localRideStore'
import { reconcilePausedReminder } from '../../services/location/backgroundRideLocation'
import { useEffect, useRef, useState } from 'react'
import { AppState, StatusBar, BackHandler, Button, Linking, Platform, ScrollView, StyleSheet, Text } from 'react-native'
import { notificationAccess, readRecordingReadiness, type RecordingReadiness } from '../../services/location/recordingReadiness'
import { requestBackgroundRidePermission, recordingErrorMessage } from '../../services/location/backgroundRideLocation'
import { updateRiderPreferences } from '../../services/garage/riderPreferences'
export function RecordingSettings({userId,firstUse,onClose,onComplete}:{userId:string;firstUse:boolean;onClose:()=>void;onComplete:()=>void}){
 const [status,setStatus]=useState<RecordingReadiness|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const [reminder,setReminder]=useState<ReminderConfig>({...DEFAULT_REMINDER})
 useEffect(()=>{void loadReminderConfig(userId).then(setReminder).catch(()=>undefined)},[userId])
 const lock=useRef(false),alive=useRef(true)
 const refresh=async()=>{try{const r=await readRecordingReadiness();if(alive.current)setStatus(r)}catch(e){if(alive.current)setMessage(recordingErrorMessage(e))}}
 useEffect(()=>{alive.current=true;void refresh();const a=AppState.addEventListener('change',s=>{if(s==='active')void refresh()});const b=BackHandler.addEventListener('hardwareBackPress',()=>{if(!lock.current)onClose();return true});return()=>{alive.current=false;a.remove();b.remove()}},[])
 const run=async(work:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await work()}catch(e){if(alive.current)setMessage(recordingErrorMessage(e))}finally{await refresh();lock.current=false;if(alive.current)setBusy(false)}}
 const changeReminder=(next:ReminderConfig)=>void run(async()=>{
  if(next.enabled){
   await requestBackgroundRidePermission()
   const granted=await prepareReminderAlerts(true)
   if(next.method!=='vibration'&&!granted)throw Error('Allow notifications before enabling this alert method.')
  }
  await saveReminderConfig(userId,next);setReminder(next)
  const ride=await findRecoverableRide(userId)
  if(ride?.lifecycle==='paused')await reconcilePausedReminder(ride)
 })
 return <ScrollView contentContainerStyle={styles.page}><StatusBar barStyle="dark-content"/>
  <Text style={styles.title}>{firstUse?'Set up ride recording':'Recording & Permissions'}</Text>
  <Text>Cycle Bud uses precise location during your ride, including with the screen locked. Manual pause or ending a ride stops location recording. If Pause Reminder is enabled, separate movement monitoring can continue while paused.</Text>
  <Text style={styles.heading}>Location</Text><Text>{status?.location??'Checking…'}</Text>
  <Button title="Enable Location Access" disabled={busy} onPress={()=>void run(()=>requestBackgroundRidePermission())}/>
  <Text style={styles.heading}>Recording notification</Text><Text>{status?.notifications??'Checking…'}</Text>
  <Text>The notification helps you see that recording is running. Notification permission alone does not prove GPS is working.</Text>
  <Button title="Enable Recording Notification" disabled={busy} onPress={()=>void run(async()=>{await notificationAccess(true)})}/>
  {Platform.OS==='android'?<><Text style={styles.heading}>Battery — check once on this phone</Text><Text>In Android App settings → Battery, choose Unrestricted. On Samsung, remove Cycle Bud from sleeping/deep sleeping apps. These settings need a manual check; Cycle Bud cannot verify them.</Text></>:null}
  <Text style={styles.heading}>Pause Reminder · experimental</Text>
  <Text>Optional movement monitoring while paused. It does not record your route or resume the ride. Background reliability and battery cost are still being tested.</Text>
  <Button title={reminder.enabled?'Disable Pause Reminder':'Enable Pause Reminder'} disabled={busy} onPress={()=>changeReminder({...reminder,enabled:!reminder.enabled})}/>
  <Text>Repeat: {reminder.interval==='once'?'Once':`${reminder.interval/60000} minutes`} · Alert: {reminder.method}</Text>
  <Button title="Change repeat interval" disabled={busy} onPress={()=>changeReminder({...reminder,interval:reminder.interval==='once'?60000:reminder.interval===60000?120000:reminder.interval===120000?300000:'once'})}/>
  <Button title="Change alert method" disabled={busy} onPress={()=>changeReminder({...reminder,method:reminder.method==='both'?'notification':reminder.method==='notification'?'vibration':'both'})}/>
  <Button title="Open Phone App Settings" disabled={busy} onPress={()=>void Linking.openSettings().catch(e=>setMessage(recordingErrorMessage(e)))}/>
  <Button title="Refresh Checks" disabled={busy} onPress={()=>void refresh()}/>
  <Text>We check access before each ride without showing this full screen again. If permissions change or location is switched off, you will see a warning.</Text>
  {message?<Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>:null}
  <Button title={firstUse?'Finish Setup and Continue':'Save Setup'} disabled={busy||status?.location!=='Location permissions granted'} onPress={()=>void run(async()=>{await updateRiderPreferences(userId,{setupReviewed:true});if(alive.current)onComplete()})}/>
  <Button title="Back" disabled={busy} onPress={onClose}/>
  <Text>Preferences are stored for this account on this phone.</Text>
 </ScrollView>
}
const styles=StyleSheet.create({page:{padding:24,paddingTop:48,paddingBottom:48,gap:16,backgroundColor:'#fff',flexGrow:1},title:{fontSize:28,fontWeight:'700'},heading:{fontSize:18,fontWeight:'600'},error:{color:'#a32626'}})
