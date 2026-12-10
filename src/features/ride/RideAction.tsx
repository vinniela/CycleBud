import { Pressable, StyleSheet, Text } from 'react-native'
// Shared visual control; command ownership remains in the existing controller.
export function RideAction({title,onPress,disabled=false,color,accessibilityLabel}:{title:string;onPress:()=>void;disabled?:boolean;color?:string;accessibilityLabel?:string}) {
 const danger=!!color && /b5482a|b94f43|a83c32/.test(color)
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??title} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
 style={({pressed})=>[s.button,{backgroundColor:danger?'#AD302D':'#3F6B3B',opacity:disabled?0.45:pressed?0.8:1}]}><Text style={s.text}>{title}</Text></Pressable>
}
const s=StyleSheet.create({button:{minHeight:56,borderRadius:18,paddingHorizontal:20,paddingVertical:16,alignItems:'center',justifyContent:'center'},text:{color:'#fff',fontSize:16,fontWeight:'700',textAlign:'center'}})
