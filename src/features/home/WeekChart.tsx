import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { fieldWeek } from './fieldWeek'
const names=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
export function WeekChart({week,today,comparison}:{week:ReturnType<typeof fieldWeek>;today:number;comparison:number|null}){
 const [bars,setBars]=useState(false),[picked,pick]=useState<number|null>(null),[width,setWidth]=useState(0)
 const selected=picked??today, day=week.days[selected]!,max=Math.max(1,...week.days.map(d=>d.km))
 const points=week.days.map((d,i)=>({x:(i+.5)*width/7,y:72-64*d.km/max,known:i<=today&&!d.missing}))
 return <View style={{gap:8,backgroundColor:'#fff',padding:16,borderRadius:16}}>
 <Text accessibilityRole="header" style={{fontWeight:'700',fontSize:22}}>Your week in rides</Text>
 <Text style={{fontSize:30,fontWeight:'700',color:'#1D231B'}}>{!week.count?'Your week starts here.':week.missing?'Distance incomplete':week.km.toFixed(1)+' km'}</Text>
 <Text>{week.count?'Saved rides on this phone':'Your week starts with your first saved ride.'}</Text>
 {comparison!==null&&<Text>{comparison>0?'+':''}{comparison}% vs the same period last week · on this phone</Text>}
 <View style={{flexDirection:'row'}}>{['Line','Bars'].map((label,i)=><Pressable key={label} accessibilityRole="button" accessibilityState={{selected:bars===!!i}} onPress={()=>setBars(!!i)} style={{minHeight:48,padding:12,backgroundColor:bars===!!i?'#E7EAE1':'transparent'}}><Text>{label}</Text></Pressable>)}</View>
 <View accessible={false} importantForAccessibility="no-hide-descendants" onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{height:80}}>
 {width>0&&points.map((p,i)=>{if(!p.known)return null
 const q=points[i-1],w=q?Math.hypot(p.x-q.x,p.y-q.y):0
 return <View key={i} style={{position:'absolute',top:0,left:0}}>{!bars&&q?.known&&<View style={{position:'absolute',left:(p.x+q.x-w)/2,top:(p.y+q.y)/2-1,width:w,height:2,backgroundColor:'#3E6E8E',transform:[{rotate:Math.atan2(p.y-q.y,p.x-q.x)+'rad'}]}}/>}
 <View style={{position:'absolute',left:p.x-(bars?7:3),top:p.y-2,width:bars?14:6,height:bars?Math.max(2,74-p.y):6,borderRadius:3,backgroundColor:'#3E6E8E'}}/></View>})}</View>
 <View style={{flexDirection:'row',flexWrap:'wrap'}}>{names.map((label,i)=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label+(i===today?', today':'')} accessibilityState={{selected:selected===i}} onPress={()=>pick(i)} style={{minHeight:48,minWidth:35,flex:1,justifyContent:'center',alignItems:'center',borderBottomWidth:selected===i?2:0,borderColor:'#3F6B3B'}}><Text style={{fontWeight:i===today?'bold':'normal'}}>{label}</Text></Pressable>)}</View>
 <Text accessibilityLiveRegion="polite">{names[selected]} {day.date}{selected===today?' · Today':''} · {selected>today?'Upcoming':!week.count?'No saved rides':day.missing?'Distance unavailable':day.km.toFixed(1)+' km · '+day.n+' saved ride'+(day.n===1?'':'s')}</Text>
 {week.count>0&&<Text>Cycling highlight · You rode on {week.days.filter(d=>d.n).length} {week.days.filter(d=>d.n).length===1?'day':'days'} this week.</Text>}</View>
}
