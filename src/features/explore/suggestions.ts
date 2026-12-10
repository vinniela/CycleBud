import Storage from '@react-native-async-storage/async-storage'
import type {Place} from './placeStore'
import {NetworkDeadline} from '../../services/network/networkDeadline'
export function submissionArgs(owner:string,p:Place){
 if(!owner.trim())throw Error('Sign in to suggest a place.')
 return {p_owner:owner,p_name:p.name,p_county:p.county,p_category:p.category,p_lat:p.lat,p_lng:p.lng}
}
const receiptKey=(o:string,p:Place)=>'@cyclebud/suggestion-receipt/v1/'+encodeURIComponent(JSON.stringify(Object.values(submissionArgs(o,p))))
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s)
export async function readReceipt(owner:string,p:Place){
 const v=await Storage.getItem(receiptKey(owner,p));if(v&&!uuid(v))throw Error('Unreadable receipt');return v
}
export async function submitPlace(owner:string,p:Place){
 const {supabase}:typeof import('../../services/supabase/client')=require('../../services/supabase/client')
 const args=submissionArgs(owner,p)
 const result=await new NetworkDeadline(12000).run(signal=>supabase.rpc('submit_destination_suggestion',args).abortSignal(signal))
 if(result.error||!uuid(result.data))throw Error('No receipt confirmed. Your private place is saved. Retry when connected.')
 try{await Storage.setItem(receiptKey(owner,p),result.data);return {saved:true}}
 catch{return {saved:false}}
}
