import {NetworkDeadline} from '../../services/network/networkDeadline'
export type Mode='mine'|'inbox'|'targets'
export type Decision='approved'|'declined'|'merged'
export type Item={id:string;place_name:string;county:string;category:string;lat:number;lng:number;outcome?:Decision|'pending';reason?:string;matched_name?:string;reviewed_at?:string}
export async function page(owner:string,mode:Mode,after?:string,search=''){
 const {supabase}:typeof import('../../services/supabase/client')=require('../../services/supabase/client')
 const r=await new NetworkDeadline(12000).run(signal=>supabase.rpc('destination_review_page',{p_owner:owner,p_view:mode,p_after:after,p_search:search}).abortSignal(signal))
 if(r.error)throw Error(r.error.code==='42501'?'Reviewer access unavailable.':'Could not load current review data.')
 const d=r.data as unknown as {reviewer:boolean;rows:Item[]}
 if(!d||typeof d.reviewer!=='boolean'||!Array.isArray(d.rows)||!d.rows.every(v=>v&&typeof v.id==='string'&&typeof v.place_name==='string'&&typeof v.county==='string'&&typeof v.category==='string'&&Number.isFinite(v.lat)&&Number.isFinite(v.lng)&&(mode==='targets'||['pending','approved','declined','merged'].includes(v.outcome??''))))throw Error('Unexpected review response.')
 return {reviewer:d.reviewer,rows:d.rows.slice(0,20),next:d.rows.length>20?d.rows[19]?.id:undefined}
}
export async function decide(owner:string,id:string,action:Decision,target?:string,reason?:string){
 const {supabase}:typeof import('../../services/supabase/client')=require('../../services/supabase/client')
 const r=await new NetworkDeadline(12000).run(signal=>supabase.rpc('decide_destination',{p_owner:owner,p_id:id,p_action:action,p_target:target,p_reason:reason}).abortSignal(signal))
 if(r.error||r.data!==action)throw Error(r.error?.message.includes('Identical approved')?'An identical approved place exists. Choose Merge.':'Decision not confirmed. Refresh the inbox before retrying.')
}
