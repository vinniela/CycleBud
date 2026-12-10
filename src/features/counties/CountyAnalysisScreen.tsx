import { useEffect, useRef, useState } from 'react'
import { BackHandler, Button, FlatList, Platform, StatusBar, StyleSheet, Text, View } from 'react-native'
import { getCountyAnalysis, type CountyAnalysis } from '../../services/passport/countyAnalysis'
import { recordingErrorMessage } from '../../services/location/backgroundRideLocation'

export function CountyAnalysisScreen({userId,onClose,onOpenCounty,closeLabel='Back to Home'}:{userId:string;onClose:()=>void;closeLabel?:string;onOpenCounty:(code:string,name:string,summaries?:CountyAnalysis[],summaryAsOf?:string)=>void}) {
  const [rows,setRows]=useState<CountyAnalysis[]|null>(null)
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [updated,setUpdated]=useState('')
  const alive=useRef(true),lock=useRef(false)
  const refresh=async()=>{
    if(lock.current)return
    lock.current=true;setBusy(true);setError('')
    try {
      const result=await getCountyAnalysis(userId)
      if(alive.current){setRows(result);setUpdated(new Date().toLocaleString())}
    } catch(e){if(alive.current)setError(recordingErrorMessage(e))}
    finally{lock.current=false;if(alive.current)setBusy(false)}
  }
  useEffect(()=>{alive.current=true;void refresh();const back=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true});return()=>{alive.current=false;back.remove()}},[userId,onClose])
  return <View style={styles.screen}><StatusBar barStyle="dark-content"/><FlatList data={rows??[]} keyExtractor={row=>row.code} contentContainerStyle={styles.content}
    ListHeaderComponent={<View style={styles.header}>
      <Text style={styles.eyebrow}>CYCLE BUD · COUNTY PASSPORT</Text>
      <Text style={styles.title}>Your counties</Text>
      <Text style={styles.text}>{rows ? `${rows.filter(r=>r.visited).length}/${rows.length} counties unlocked` : 'Your county progress and recorded kilometres'}</Text>
      <Text style={styles.text}>Distance includes each completed cloud ride with stored geometry, including short county segments. Passport unlocks are shown separately.</Text>
      <Text style={styles.note}>Unsynced rides are excluded. Older geometry and GPS gaps can affect distance. These are recorded kilometres, not a verified lifetime total.</Text>
      {updated ? <Text style={styles.note}>Last loaded: {updated}{error?' · Refresh failed; showing previous results':''}</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>Could not load fresh totals: {error}. Connect to the internet and retry.</Text> : null}
      <Button color="#176747" title={busy?'Loading…':'Refresh County Totals'} disabled={busy} onPress={()=>void refresh()} />
      <Button color="#52695c" title={closeLabel} onPress={onClose} />
    </View>}
    ListEmptyComponent={<Text style={styles.text}>{busy?'Loading your counties…':error?'County totals are unavailable.':'No county data is available yet.'}</Text>}
    renderItem={({item})=><View style={styles.card}>
      <View style={styles.row}><Text style={styles.name}>{item.name}</Text><Text style={item.visited?styles.unlocked:styles.note}>{item.visited?'Unlocked':'Locked'}</Text></View>
      <Text style={styles.distance}>{item.distanceKm.toFixed(2)} <Text style={styles.unit}>km</Text></Text>
      <Text style={styles.text}>Recorded distance · {item.rideCount} {item.rideCount===1?'ride':'rides'}</Text>
      <Button color="#176747" title="View County Map" onPress={()=>onOpenCounty(item.code,item.name,rows??[],updated)}/>
    </View>} />
  </View>
}
const styles=StyleSheet.create({screen:{flex:1,backgroundColor:'#f3f7f4',paddingTop:Platform.OS==='android'?(StatusBar.currentHeight??24)+8:44,paddingBottom:24},content:{padding:24,gap:12},header:{gap:14,marginBottom:10},eyebrow:{fontSize:12,letterSpacing:2,color:'#357052',fontWeight:'700'},title:{fontSize:32,fontWeight:'700',color:'#172922'},text:{fontSize:15,lineHeight:22,color:'#354f40'},note:{fontSize:13,lineHeight:20,color:'#52695c'},error:{color:'#92362e',lineHeight:22},card:{backgroundColor:'#fff',borderRadius:18,padding:18,gap:10},row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8},name:{fontSize:20,fontWeight:'600',color:'#172922'},unlocked:{color:'#176747',fontWeight:'700'},distance:{fontSize:34,fontWeight:'700',color:'#155b40'},unit:{fontSize:18,fontWeight:'400'}})
