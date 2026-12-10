import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
export function RideCompletion({phase}:{phase:'ending'|'saving'}) {return <ScrollView contentContainerStyle={s.page}>
 <Text style={s.eyebrow}>FINISH YOUR RIDE</Text><ActivityIndicator size="large" color="#3F6B3B"/>
 <Text accessibilityRole="header" style={s.title}>{phase==='ending'?'Ending recording…':'Saving your ride…'}</Text>
 <Text style={s.body}>{phase==='ending'?'Waiting for the recorder to confirm it has stopped.':'Recording has ended. Confirming this ride in local history.'}</Text>
 <View style={s.card}><Text style={s.step}>{phase==='saving'?'✓':'1'}  End recording</Text><Text style={s.step}>2  Save on this device</Text><Text style={s.body}>Cloud sync is separate. No internet is needed for local saving.</Text></View>
 <Text style={s.body}>Please wait for confirmation. This is still the same ride.</Text>
 </ScrollView>}
const s=StyleSheet.create({page:{flexGrow:1,justifyContent:'center',padding:24,gap:24,backgroundColor:'#F6F7F2'},eyebrow:{fontSize:12,letterSpacing:2,color:'#3F6B3B',fontWeight:'700'},title:{fontSize:32,fontWeight:'700',color:'#233E28'},body:{fontSize:16,lineHeight:24,color:'#52614F'},card:{backgroundColor:'#E7EAE1',padding:20,borderRadius:20,gap:16},step:{fontSize:18,fontWeight:'600',color:'#233E28'}})
