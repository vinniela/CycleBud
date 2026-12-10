import {useEffect,useRef,useState,type SetStateAction} from 'react'
import {listGarageDrafts,persistGarageDraft,clearGarageDraft,type DraftEntry,type GarageDraft} from '../../services/garage/drafts'
export function useGarageDrafts<T extends GarageDraft>(owner:string,scope:string){
 const identity=owner+'\n'+scope
 const [state,setState]=useState<{identity:string;value:T}|null>(null)
 const [saved,setSaved]=useState<{identity:string;rows:DraftEntry<T>[]}>({identity,rows:[]})
 const [status,setStatus]=useState('Loading saved drafts…')
 const [readyFor,setReadyFor]=useState<string|null>(null)
 const ready=readyFor===identity
 const setReady=(value:boolean)=>setReadyFor(value?identity:null)
 const active=useRef(identity),mounted=useRef(false),sequence=useRef(0)
 active.current=identity
 const valid=()=>mounted.current&&active.current===identity
 const draft=state?.identity===identity?state.value:null
 const rows=saved.identity===identity?saved.rows:[]
 const refresh=async()=>{const next=await listGarageDrafts<T>(owner,scope);if(valid()){setSaved({identity,rows:next});setReady(true)}}
 const retry=async()=>{try{await refresh();if(valid())setStatus('Saved drafts are available on this phone.')}catch(e){if(valid()){setReady(false);setStatus(e instanceof Error?e.message:'Draft storage unavailable.')}}}
 useEffect(()=>{mounted.current=true;setReady(false);void retry();return()=>{mounted.current=false;sequence.current++}},[identity])
 const setDraft=(next:SetStateAction<T|null>)=>{if(!ready)return;setState(previous=>{const value=typeof next==='function'?next(previous?.identity===identity?previous.value:null):next;return value?{identity,value}:null})}
 const persist=async(value:T)=>{const entry=await persistGarageDraft(owner,scope,value);await refresh();return entry}
 useEffect(()=>{
  if(!draft)return
  let live=true;const ticket=++sequence.current;setStatus('Saving draft on this phone…')
  void persist(draft).then(()=>{if(live&&valid()&&ticket===sequence.current)setStatus('Draft saved on this phone')}).catch(()=>{if(live&&valid()&&ticket===sequence.current)setStatus('Draft not saved on this phone. Keep editing open and retry.')})
  return()=>{live=false}
 },[draft,identity])
 const keep=async()=>{if(!draft)return;await persist(draft);if(valid()){setDraft(null);setStatus('Draft saved on this phone')}}
 const finish=async(value:T)=>{const cleared=await clearGarageDraft(owner,scope,value.id,JSON.stringify(value));await refresh();if(valid()){if(cleared)setDraft(null);setStatus(cleared?'Online save confirmed.':'Online save confirmed; newer draft retained.')}return cleared}
 const discard=async(entry:DraftEntry<T>)=>{const cleared=await clearGarageDraft(owner,scope,entry.value.id,entry.revision);await refresh();if(valid())setStatus(cleared?'Draft discarded. Confirmed records were kept.':'Draft changed. Review it before discarding.');return cleared}
 return {draft,setDraft,rows,status,ready,persist,keep,finish,discard,retry}
}
