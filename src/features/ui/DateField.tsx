import { useState } from 'react'
import { Modal, View, Text, ScrollView, Pressable } from 'react-native'
import { Action, textStyles as t } from './Controls'
import { calendarDate as format, calendarMonth, calendarCells } from '../../domain/garage/calendar'
export function DateField({label,value,onChange,disabled=false,allowFuture=false}:{label:string;value:string;onChange:(v:string)=>void;disabled?:boolean;allowFuture?:boolean}){
 const [open,setOpen]=useState(false),[month,setMonth]=useState(new Date())
 const show=()=>{if(disabled)return;setMonth(calendarMonth(value));setOpen(true)}
 const select=(v:string)=>{if(disabled||(!allowFuture&&v>format(new Date())))return;onChange(v);setOpen(false)}
 const cells=calendarCells(month)
 return <View><Text style={t.body}>{label}</Text><Action secondary disabled={disabled} title={value||'Choose date'} onPress={show}/>
 <Modal visible={open} onRequestClose={()=>setOpen(false)} animationType="slide"><ScrollView contentContainerStyle={t.page}>
 <Text style={t.heading}>{label}</Text><Text style={t.body}>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</Text>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{[-12,-1,1,12].map(n=><Action key={n} secondary title={n===-12?'Previous year':n===12?'Next year':n===-1?'Previous month':'Next month'} onPress={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+n,1))}/>)}</View>
 <Text style={t.body}>{allowFuture?'Select a date. Future dates are allowed.':'Select a date up to today.'}</Text>
 <View style={{flexDirection:'row'}}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><Text key={day} style={[t.body,{width:'14.28%',textAlign:'center'}]}>{day}</Text>)}</View>
 <View style={{flexDirection:'row',flexWrap:'wrap'}}>{cells.map((v,i)=>{if(!v)return <View key={'blank-'+i} style={{width:'14.28%',minHeight:48}}/>;const future=!allowFuture&&v>format(new Date()),selected=v===value;return <Pressable key={v} accessibilityRole="button" accessibilityLabel={v} accessibilityState={{disabled:disabled||future,selected}} disabled={disabled||future} onPress={()=>select(v)} style={{width:'14.28%',minHeight:48,alignItems:'center',justifyContent:'center',opacity:future?0.3:1,backgroundColor:selected?'#214a32':'transparent',borderRadius:24}}><Text style={[t.body,{color:selected?'#ffffff':'#214a32'}]}>{Number(v.slice(-2))}</Text></Pressable>})}</View>
 <Action title="Clear date" secondary onPress={()=>select('')}/><Action title="Cancel" onPress={()=>setOpen(false)}/>
 </ScrollView></Modal></View>
}
