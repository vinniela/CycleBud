import { useEffect,useRef,useState } from 'react'
import { BackHandler,Button,Platform,StatusBar,ScrollView,StyleSheet,Text,View } from 'react-native'
import { restoreMyRides,backupMyRecordingDetails,type CloudProgress } from '../../services/rides/rideRestore'
import { recordingErrorMessage } from '../../services/location/backgroundRideLocation'
export function CloudRidesScreen({userId,onClose}:{userId:string;onClose:()=>void}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[counts,setCounts]=useState<CloudProgress>({done:0,skipped:0,summary:0})
 const alive=useRef(true),cancelled=useRef(false),lock=useRef(false)
 const leave=()=>{cancelled.current=true;onClose()}
 useEffect(()=>{alive.current=true;const b=BackHandler.addEventListener('hardwareBackPress',()=>{leave();return true});return()=>{alive.current=false;cancelled.current=true;b.remove()}},[])
 const run=async(restore:boolean)=>{
  if(lock.current)return
  lock.current=true;cancelled.current=false;setBusy(true);setCounts({done:0,skipped:0,summary:0});setMessage(restore?'Restoring missing rides…':'Backing up original recording details…')
  try{
   await (restore?restoreMyRides:backupMyRecordingDetails)(userId,{cancelled:()=>cancelled.current,progress:c=>{if(alive.current)setCounts(c)}})
   if(alive.current)setMessage(cancelled.current?'Stopped. Completed work was kept.':'Finished. Existing local rides were preserved.')
  }catch(e){if(alive.current)setMessage(`Stopped: ${recordingErrorMessage(e)} Completed work was kept. You can retry.`)}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 return <ScrollView contentContainerStyle={styles.page}><StatusBar barStyle="dark-content"/>
  <Text style={styles.eyebrow}>CYCLE BUD · CLOUD RIDES</Text><Text style={styles.title}>Keep your rides</Text>
  <View style={styles.card}><Text style={styles.heading}>1. Preserve older recordings</Text><Text style={styles.text}>Earlier syncs stored the route and summary, but not individual GPS speed and altitude readings. Back up those details while the original rides are still on this phone.</Text><Button color="#176747" title="Back Up Recording Details" disabled={busy} onPress={()=>void run(false)}/></View>
  <View style={styles.card}><Text style={styles.heading}>2. Restore missing rides</Text><Text style={styles.text}>Download completed cloud rides for this account. Active, unsynced and existing local rides are never replaced. Rides without a details backup restore their available route and summary; speed and elevation readings stay unavailable.</Text><Button color="#176747" title="Restore My Rides" disabled={busy} onPress={()=>void run(true)}/></View>
  <Text style={styles.text}>Internet is required. Each network operation has a deadline. Retry is safe; already completed work is retained.</Text>
  <Text accessibilityLiveRegion="polite" style={styles.text}>{message}</Text><Text style={styles.text}>{counts.done} completed · {counts.skipped} skipped · {counts.summary} restored without original point details</Text>
  {busy?<Button title="Stop After Current Request" color="#a54a37" onPress={()=>{cancelled.current=true;setMessage('Stopping after the current request…')}}/>:null}
  <Button color="#52695c" title={busy?'Stop and Go Back':'Back'} onPress={leave}/>
  <Text style={styles.text}>Keep this phone's data until restoration has been checked on a separate installation. Do not uninstall to test backup.</Text>
 </ScrollView>
}
const styles=StyleSheet.create({page:{flexGrow:1,padding:24,paddingTop:Platform.OS==='android'?(StatusBar.currentHeight??24)+16:48,paddingBottom:40,backgroundColor:'#f3f7f4',gap:18},eyebrow:{color:'#357052',letterSpacing:2,fontWeight:'700'},title:{fontSize:32,fontWeight:'700',color:'#172922'},heading:{fontSize:20,fontWeight:'600',color:'#172922'},text:{fontSize:15,lineHeight:23,color:'#3e594a'},card:{padding:18,gap:14,backgroundColor:'#fff',borderRadius:18}})
