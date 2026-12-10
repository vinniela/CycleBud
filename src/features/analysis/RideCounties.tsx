import { useEffect,useRef,useState } from 'react'
import { Button,Text,View,StyleSheet } from 'react-native'
import type { LocalRide } from '../../domain/rides/types'
import { getRideCounties } from '../../services/passport/rideCounties'
import { cacheRideCounties } from '../../services/rides/localRideStore'
export function RideCounties({ride}:{ride:LocalRide}){
 const [rows,setRows]=useState(ride.countyCoverage),[note,setNote]=useState(ride.countyCoverageAt?`Last checked ${new Date(ride.countyCoverageAt).toLocaleString()}`:''),[busy,setBusy]=useState(false)
 const alive=useRef(true),lock=useRef(false)
 const refresh=async()=>{
  if(lock.current)return
  lock.current=true;setBusy(true)
  try{const result=await getRideCounties(ride.id,ride.userId),at=new Date().toISOString();if(!alive.current)return;setRows(result);setNote(`Checked ${new Date(at).toLocaleString()}`);await cacheRideCounties(ride.id,ride.userId,result,at)}
  catch{if(alive.current)setNote('Could not refresh or cache county coverage. Connect and retry. Any shown results are the last available.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 useEffect(()=>{alive.current=true;if(ride.syncState==='synced')void refresh();return()=>{alive.current=false}},[ride.id,ride.syncState])
 return <View style={s.card}><Text style={s.heading}>Counties crossed</Text>
  {ride.syncState!=='synced'?<Text style={s.text}>Sync this ride to calculate its county coverage.</Text>:<>
   {rows?.map(r=><View key={r.code} style={s.row}><Text style={s.text}>{r.name}</Text><Text style={s.text}>{r.distanceKm.toFixed(2)} km</Text></View>)}
   {rows?.length===0?<Text style={s.text}>No positive recorded distance inside a county was returned.</Text>:rows===undefined?<Text style={s.text}>{busy?'Loading county coverage…':'County coverage unavailable.'}</Text>:null}
   <Text style={s.note}>{note}</Text><Button color="#258565" title={busy?'Checking…':'Refresh Counties'} disabled={busy} onPress={()=>void refresh()}/>
  </>}
  <Text style={s.note}>Recorded distance inside each county. A short segment can count here without unlocking its Passport.</Text>
 </View>
}
const s=StyleSheet.create({card:{backgroundColor:'#FFF',borderWidth:1,borderColor:'#DCE3D5',padding:16,borderRadius:20,gap:12},heading:{color:'#233E28',fontSize:21,fontWeight:'600'},text:{color:'#233E28',fontSize:15,lineHeight:22},note:{color:'#52614F',fontSize:13,lineHeight:20},row:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:8}})
