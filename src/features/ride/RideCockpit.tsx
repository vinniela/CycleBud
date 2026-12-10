import { StyleSheet, Text, View } from 'react-native'
import { formatDuration } from '../../domain/rides/postRideAnalysis'
import type { LocalRide } from '../../domain/rides/types'
import type { recordingHealth } from '../../domain/rides/recordingHealth'
export function RideCockpit({ride,health,speed,elapsed,paused,peak,ascent,descent}:{ride:LocalRide;health:ReturnType<typeof recordingHealth>;speed:number|null;elapsed:number;paused:number;peak:number|null;ascent:number|null;descent:number|null}) {
 const label=ride.lifecycle==='paused'?'Paused':health.state==='RECOVERING'?'Checking recovery':health.state==='RECORDING_HEALTHY'?'Recording':health.state==='INITIALISING'?'Finding your GPS':health.state==='GPS_DELIVERY_DEGRADED'?'GPS delayed':'Recording needs attention'
 // A fresh imported point is evidence. Notification presence alone is not.
 const current=health.state==='RECORDING_HEALTHY'?speed:null
 return <View style={s.stack}>
  <View style={[s.health,health.warning&&s.warning]}><Text accessibilityRole="header" style={s.healthTitle}>{label}</Text><Text style={s.healthCopy}>{health.text}</Text></View>
  <View style={s.instrument}>
   <Text style={s.kicker}>CURRENT SPEED</Text><Text style={s.speed}>{current==null?'—':current.toFixed(1)}</Text><Text style={s.speedUnit}>km/h · GPS estimate</Text>
   <View style={s.rule}/><View style={s.row}>
    <View style={s.primaryCell}><Text style={s.lightLabel}>Recorded distance</Text><Text style={s.primary}>{ride.metrics.distanceKm.toFixed(2)} <Text style={s.smallUnit}>km</Text></Text></View>
    <View style={s.primaryCell}><Text style={s.lightLabel}>Elapsed time</Text><Text style={s.primary}>{formatDuration(elapsed)}</Text></View>
   </View>
  </View>
  <View style={s.row}><Stat label="Max GPS speed" value={peak==null?'—':peak.toFixed(1)} unit="km/h"/><Stat label="Estimated gain" value={ascent==null?'—':String(ascent)} unit="m"/><Stat label="Estimated loss" value={descent==null?'—':String(descent)} unit="m"/></View>
  <Text style={s.caption}>{ride.points.length} saved GPS points · Paused {formatDuration(paused)}. Elapsed includes pauses. Missing readings stay unavailable.</Text>
 </View>
}
function Stat({label,value,unit}:{label:string;value:string;unit:string}){return <View style={s.stat}><Text style={s.statLabel}>{label}</Text><Text style={s.statValue}>{value} <Text style={s.statUnit}>{unit}</Text></Text></View>}
const s=StyleSheet.create({stack:{gap:16},health:{backgroundColor:'#E7EAE1',borderRadius:18,padding:18,gap:5},warning:{backgroundColor:'#FFF0DA'},healthTitle:{fontSize:18,fontWeight:'700',color:'#233E28'},healthCopy:{fontSize:14,lineHeight:21,color:'#4C523D'},instrument:{backgroundColor:'#233E28',borderRadius:30,padding:24,gap:8},kicker:{color:'#C6D8B5',fontSize:12,fontWeight:'700',letterSpacing:2},speed:{color:'#F3F6E8',fontSize:80,fontWeight:'700',fontVariant:['tabular-nums']},speedUnit:{color:'#CBD7C7',fontSize:15},rule:{height:1,backgroundColor:'#52654D',marginVertical:16},row:{flexDirection:'row',flexWrap:'wrap',gap:12},primaryCell:{flexGrow:1,flexBasis:140,gap:6},primary:{color:'#FFF',fontSize:29,fontWeight:'600',fontVariant:['tabular-nums']},smallUnit:{fontSize:16},lightLabel:{color:'#CBD7C7',fontSize:13},stat:{backgroundColor:'#FFF',borderColor:'#DCE3D5',borderWidth:1,borderRadius:18,padding:16,flexGrow:1,flexBasis:100,gap:8},statLabel:{color:'#52614F',fontSize:13},statValue:{fontSize:24,color:'#233E28',fontWeight:'700'},statUnit:{fontSize:13,fontWeight:'400'},caption:{fontSize:13,lineHeight:20,color:'#52614F'}})
