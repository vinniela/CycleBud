import { View, Text } from 'react-native'
import type { LocalRide } from '../../domain/rides/types'
import { displayRoute } from '../../domain/rides/displayRoute'

export function RouteRibbon({ride,small=false}:{ride:LocalRide;small?:boolean}){
 const segments=displayRoute(ride).segments.filter(s=>s.length>=2)
 if(!segments.length)return <Text>No recorded trail</Text>
 const [lat,lon]=segments[0]![0]!,cos=Math.cos(lat*Math.PI/180)
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
 const total=segments.reduce((n,s)=>n+s.length,0)
 const stride=Math.max(1,Math.ceil(total/180))
 const paths=segments.map(s=>s.filter((_,i)=>i%stride===0||i===s.length-1).map(([y,x])=>{
  const p={x:((x-lon+540)%360-180)*cos,y:lat-y}
  minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)
  return p
 }))
 const scale=Math.min((small?86:160)/Math.max(maxX-minX,1e-9),(small?25:46)/Math.max(maxY-minY,1e-9))
 if(maxX===minX&&maxY===minY)return <Text>No recorded trail</Text>
 return <View accessible accessibilityLabel="Recorded ride trace" style={{height:small?40:60,width:small?106:184,maxWidth:'100%',overflow:'hidden'}}>
 {paths.flatMap((path,j)=>path.slice(1).map((p,i)=>{
  const q=path[i]!,dx=(p.x-q.x)*scale,dy=(p.y-q.y)*scale,width=Math.hypot(dx,dy)
  return <View key={j+':'+i} style={{position:'absolute',left:10+((p.x+q.x)/2-minX)*scale-width/2,top:7+((p.y+q.y)/2-minY)*scale,width,height:2,backgroundColor:'#3E6E8E',transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>
 }))}</View>
}
