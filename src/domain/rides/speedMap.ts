import type { LocalRide } from './types'
import { postRideAnalysis } from './postRideAnalysis'
const colours=[[89,184,255],[107,220,139],[255,189,89],[255,104,104]]
export function speedColour(kmh:number,peak:number):string{
 const position=Math.max(0,Math.min(3,peak>0?kmh/peak*3:0)),i=Math.min(2,Math.floor(position)),fraction=position-i
 return '#'+colours[i]!.map((v,j)=>Math.round(v+(colours[i+1]![j]!-v)*fraction).toString(16).padStart(2,'0')).join('')
}
export function speedMap(ride:LocalRide){
 const analysis=postRideAnalysis(ride),start=Date.parse(ride.startedAt??ride.createdAt),byTime=new Map(ride.points.map(p=>[p.timestamp,p]))
 const edges:{coordinates:[number,number][];colour:string}[]=[]
 for(const group of analysis.segments)for(let i=1;i<group.length;i++){
  const a=byTime.get(Math.round(start+group[i-1]!.seconds*1000)),b=byTime.get(Math.round(start+group[i]!.seconds*1000))
  if(!a||!b||Math.abs(a.latitude)>85.05112878||Math.abs(b.latitude)>85.05112878)continue
  edges.push({coordinates:[[a.latitude,a.longitude],[b.latitude,b.longitude]],colour:speedColour((group[i-1]!.kmh+group[i]!.kmh)/2,analysis.peak??0)})
 }
 return {edges,peak:analysis.peak,eligible:analysis.eligible}
}
