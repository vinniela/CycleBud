import {useEffect,useRef,useState} from 'react'
import {Text,View} from 'react-native'
import {Action,textStyles as t} from '../ui/Controls'
import type {Place} from './placeStore'
import {readReceipt,submitPlace} from './suggestions'

export function SuggestPlace({owner,place,onReview}:{owner:string;place:Place;onReview:()=>void}){
 const [mode,set]=useState<'loading'|'private'|'preview'|'sending'|'received'>('loading')
 const [message,say]=useState(''),alive=useRef(false),lock=useRef(false)
 useEffect(()=>{alive.current=true
   readReceipt(owner,place).then(v=>{if(alive.current)set(v?'received':'private')})
    .catch(()=>{if(alive.current){set('private');say('Saved receipt unavailable. Resubmitting this pin will not duplicate it.')}})
   return()=>{alive.current=false}
 },[owner,place.name,place.category,place.county,place.lat,place.lng])
 async function send(){if(lock.current||mode!=='preview')return;lock.current=true;set('sending');say('')
   try{const ack=await submitPlace(owner,place);if(alive.current){set('received');if(!ack.saved)say('Received, but the receipt could not be saved on this phone.')}}
   catch{if(alive.current){set('preview');say('Submission not confirmed. Your private place is still saved. Retry when connected.')}}finally{lock.current=false}
 }
 return <View>{mode==='loading'?<Text>Checking receipt…</Text>:mode==='received'?<><Text style={t.body}>Submission received. Your private copy is saved separately.</Text><Action secondary title="View review status" onPress={onReview}/></>:mode==='private'?<Action secondary title="Suggest this place for review" onPress={()=>set('preview')}/>:<>
 <Text style={t.heading}>Send this pin to the review team?</Text><Text style={t.body}>{place.name} · {place.category} · {place.county}{'\n'}Pin: {place.lat}, {place.lng}</Text>
 <Text style={t.body}>Your account and this exact pin will be included. No ride or photo is sent. Suggest public places only. Removing the private copy does not withdraw a submission.</Text>
 <Action disabled={mode==='sending'} title={mode==='sending'?'Sending…':'Send for review'} onPress={()=>void send()}/><Action secondary disabled={mode==='sending'} title="Close preview" onPress={()=>{set('private');say('')}}/></>}
 {!!message&&<Text accessibilityLiveRegion="polite" style={t.body}>{message}</Text>}</View>
}
