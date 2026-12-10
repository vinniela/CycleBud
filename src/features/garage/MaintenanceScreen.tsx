import { useEffect, useRef, useState } from 'react'
import { Alert, BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { DateField } from '../ui/DateField'
import { Action, Card, textStyles as t } from '../ui/Controls'
import { palette as c } from '../ui/theme'
import { createRideId } from '../../domain/rides/id'
import { cachedComponents, type ComponentRecord } from '../../services/garage/components'
import { resolveMaintenance,reviewMaintenance,type MaintenanceReview,listMaintenance, refreshMaintenance, saveMaintenance, syncMaintenance, MAINTENANCE_STATUSES, type MaintenanceEntry, type MaintenanceRecord } from '../../services/garage/maintenance'
import { recordingErrorMessage } from '../../services/location/backgroundRideLocation'

const label=(v:string)=>v.replace('_',' ')
export function MaintenanceScreen({userId,bikeId,bikeName,onClose,recordId,ownershipDate,canEdit=true}:{userId:string;bikeId:string;bikeName:string;recordId?:string;ownershipDate?:string|null;onClose:()=>void;canEdit?:boolean}){
 const [rows,setRows]=useState<MaintenanceEntry[]>([]),[components,setComponents]=useState<ComponentRecord[]>([])
 const [draft,setDraft]=useState<MaintenanceRecord|null>(null),[status,setStatus]=useState('Loading maintenance…'),[busy,setBusy]=useState(false)
 const lock=useRef(false),alive=useRef(true)
 const [review,setReview]=useState<MaintenanceReview|null>(null),[combined,setCombined]=useState<MaintenanceRecord|null>(null)
 const openReview=async(id:string)=>{if(lock.current)return;lock.current=true;setBusy(true);try{const r=await reviewMaintenance(userId,bikeId,id);if(alive.current){setReview(r);setCombined(null);setStatus('Compare the fields that changed.')}}catch(e){if(alive.current)setStatus(recordingErrorMessage(e))}finally{lock.current=false;if(alive.current)setBusy(false)}}
 const resolve=async(choice:MaintenanceRecord|null)=>{if(!review||lock.current)return;lock.current=true;setBusy(true);try{await resolveMaintenance(userId,bikeId,review,choice);if(choice)await syncMaintenance(userId,bikeId);const latest=await listMaintenance(userId,bikeId);if(alive.current){setRows(latest);setReview(null);setStatus(latest.find(e=>e.record.id===review.local.record.id)?.pending.length?'Resolution kept on phone. Check sync status.':'Resolution confirmed.')}}catch(e){if(alive.current)setStatus(recordingErrorMessage(e))}finally{lock.current=false;if(alive.current)setBusy(false)}}
 const refresh=async()=>{
  if(lock.current)return;lock.current=true;setBusy(true)
  try{
   const local=await listMaintenance(userId,bikeId);const cached=await cachedComponents(userId,bikeId).catch(()=>[])
   if(alive.current){setRows(local);setComponents(cached)}
   try{const merged=await refreshMaintenance(userId,bikeId);if(alive.current){setRows(merged);setStatus('History refreshed. Pending phone records are preserved.')}}
   catch(e){if(alive.current)setStatus('Showing records saved on this phone. Online refresh unavailable: '+recordingErrorMessage(e))}
  }catch(e){if(alive.current)setStatus('Maintenance could not be loaded: '+recordingErrorMessage(e))}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 useEffect(()=>{alive.current=true;void refresh();return()=>{alive.current=false}},[userId,bikeId])
 const leave=()=>{if(lock.current)return;if(review){setReview(null);return}if(draft)Alert.alert('Leave maintenance details?','Unsaved form changes will be lost.',[{text:'Keep Editing',style:'cancel'},{text:'Discard Changes',style:'destructive',onPress:()=>setDraft(null)}]);else onClose()}
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(recordId)onClose();else leave();return true});return()=>sub.remove()},[draft,review,onClose])
 const commit=async()=>{
  if(!draft||lock.current)return;lock.current=true;setBusy(true);setStatus('Saving on this phone…')
  try{await saveMaintenance(userId,draft);const latest=await listMaintenance(userId,bikeId);if(alive.current){setRows(latest);setDraft(null);setStatus('Saved on this phone. Sync when connected.')}}
  catch(e){if(alive.current)setStatus('Could not save on this phone: '+recordingErrorMessage(e)+'. Keep this form open and retry.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const confirm=()=>{if(!draft||lock.current)return;if(draft.status==='completed')Alert.alert('Confirm completed work','Record this work as completed based on your confirmation?', [{text:'Keep Editing',style:'cancel'},{text:'Confirm Completed',onPress:()=>void commit()}]);else void commit()}
 const sync=async()=>{
  if(lock.current)return;lock.current=true;setBusy(true);setStatus('Syncing maintenance…')
  try{const result=await syncMaintenance(userId,bikeId);const latest=await listMaintenance(userId,bikeId);if(alive.current){setRows(latest);setStatus(`Sync: ${result.synced} updates sent, ${result.failed} failed, ${result.remaining} waiting. Records remain on this phone.`)}}
  catch(e){if(alive.current)setStatus('Sync could not finish: '+recordingErrorMessage(e)+'. Records remain on this phone.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const blank=():MaintenanceRecord=>({id:createRideId(),bikeId,componentId:null,title:'',status:'planned',performedOn:'',dueOn:'',reason:'',workDone:'',findings:'',parts:'',cost:'',notes:'',updatedAt:new Date().toISOString()})
 const field=(title:string,key:'title'|'performedOn'|'dueOn'|'reason'|'workDone'|'findings'|'parts'|'cost'|'notes',max:number)=>key==='performedOn'||key==='dueOn'?<DateField label={title} value={draft?.[key]??''} disabled={busy} allowFuture={key==='dueOn'} onChange={value=>setDraft(current=>current?{...current,[key]:value}:current)}/>:<View style={styles.field}><Text style={styles.label}>{title}</Text><TextInput accessibilityLabel={title} value={draft?.[key]??''} maxLength={max} editable={!busy} style={styles.input} multiline={['reason','workDone','findings','parts','notes'].includes(key)} onChangeText={value=>setDraft(current=>current?{...current,[key]:value}:current)}/></View>
 if(review)return <ScrollView contentContainerStyle={t.page}><Text style={t.title}>Review differences</Text><Text style={t.body}>{status}</Text>{(Object.keys(review.local.record) as (keyof MaintenanceRecord)[]).filter(k=>!['id','bikeId','updatedAt'].includes(k)&&review.local.record[k]!==review.online.record[k]).map(k=><Card key={k}><Text style={t.heading}>{k==='cost'?'Cost (KSh)':k.replace(/([A-Z])/g,' $1')}</Text><Text>This phone: {review.local.record[k]||'Not recorded'}</Text><Text>Online: {review.online.record[k]||'Not recorded'}</Text>{combined&&<Action secondary disabled={busy} title={combined[k]===review.local.record[k]?'Using phone value · choose online':'Using online value · choose phone'} onPress={()=>setCombined({...combined,[k]:combined[k]===review.local.record[k]?review.online.record[k]:review.local.record[k]})}/>}</Card>)}<Action disabled={busy} title={combined?'Submit reviewed changes':'Review my changes'} onPress={()=>combined?void resolve(combined):setCombined({...review.local.record})}/><Action secondary disabled={busy} title="Use online version" onPress={()=>Alert.alert('Use online version?','Replace the pending phone edits with the reviewed online record.',[{text:'Cancel'},{text:'Use online version',onPress:()=>void resolve(null)}])}/><Action secondary disabled={busy} title="Decide later" onPress={()=>setReview(null)}/></ScrollView>
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
  {!draft && ownershipDate?<Text style={t.body}>Owned since {ownershipDate}</Text>:null}
  <Text style={t.eyebrow}>GARAGE / {bikeName.toUpperCase()}</Text><Text style={t.title}>{draft?'Maintenance details':recordId?'Workshop record':'Maintenance history'}</Text><Text accessibilityLiveRegion="polite" style={t.body}>{status}</Text>
  {draft?<><Card>{field('Task or service title','title',120)}<Text style={styles.label}>Status: {label(draft.status)}</Text><View style={styles.choices}>{MAINTENANCE_STATUSES.map(s=><Action key={s} title={(s===draft.status?'✓ ':'')+label(s)} secondary={s!==draft.status} disabled={busy} onPress={()=>setDraft({...draft,status:s})}/>)}</View>
   <Text style={styles.label}>Related component (optional)</Text><Action title={draft.componentId===null?'✓ Bicycle only':'Bicycle only'} secondary={draft.componentId!==null} disabled={busy} onPress={()=>setDraft({...draft,componentId:null})}/>
   {components.map(item=><Action key={item.id} title={(draft.componentId===item.id?'✓ ':'')+[item.category.replace('_',' / '),item.brand,item.model,item.active?'':'(removed)'].filter(Boolean).join(' ')} secondary={draft.componentId!==item.id} disabled={busy} onPress={()=>setDraft({...draft,componentId:item.id})}/>)}
   {!components.length?<Text style={t.body}>No saved components on this phone. Open Components while online to refresh them; bicycle-only records remain available.</Text>:null}
   {field('Date performed (optional)','performedOn',10)}{field('Due date (optional)','dueOn',10)}{field('Reason (optional)','reason',2000)}{field('Work performed (optional)','workDone',2000)}{field('Findings (optional)','findings',2000)}{field('Parts used (optional)','parts',2000)}{field('Cost in KES (optional)','cost',12)}{field('Notes (optional)','notes',2000)}</Card>
   <Text style={t.body}>The record is saved on this phone first. Completed work is based on your confirmation.</Text><Text accessibilityLiveRegion="polite" style={t.body}>{status}</Text>{!draft.title.trim()?<Text style={t.body}>Enter a task or service title to save.</Text>:null}<Action title={busy?"Saving…":"Save Maintenance"} disabled={busy||!draft.title.trim()} onPress={confirm}/><Action title="Cancel" secondary disabled={busy} onPress={leave}/></>:
   <>{!recordId&&<><Text style={t.body}>{canEdit?'Record work and findings for this bicycle.':'This bicycle is retired. Restore it to edit maintenance.'}</Text><Action title="Record Maintenance" disabled={busy||!canEdit} onPress={()=>setDraft(blank())}/></>}
   {recordId&&!rows.some(e=>e.record.id===recordId)?<Text style={t.body}>{busy?"Loading this record…":"This record is unavailable on this phone."}</Text>:null}
   {!recordId&&!rows.length?<Card><Text style={t.heading}>{busy?'Loading…':'No maintenance recorded'}</Text><Text style={t.body}>Add a service, inspection or planned task when you are ready.</Text></Card>:null}
   {rows.filter(e=>!recordId||e.record.id===recordId).sort((a,b)=>(b.record.performedOn||b.record.updatedAt).localeCompare(a.record.performedOn||a.record.updatedAt)).map(entry=>{const r=entry.record,item=components.find(c=>c.id===r.componentId);return <Card key={r.id}><Text style={t.heading}>{r.title}</Text><Text style={t.body}>{label(r.status)} • Rider reported</Text><Text style={t.body}>Date: {r.performedOn||'Not recorded'}{r.dueOn?' • Due: '+r.dueOn:''}</Text><Text style={t.body}>Component: {r.componentId?(item?[item.category,item.brand,item.model,item.active?'':'(removed)'].filter(Boolean).join(' '):'Linked component (not cached)'):'Bicycle only'}</Text>
    {r.reason?<Text style={t.body}>Reason: {r.reason}</Text>:null}{r.workDone?<Text style={t.body}>Work: {r.workDone}</Text>:null}{r.findings?<Text style={t.body}>Findings: {r.findings}</Text>:null}{r.parts?<Text style={t.body}>Parts: {r.parts}</Text>:null}{r.cost?<Text style={t.body}>Cost: KES {r.cost}</Text>:null}{r.notes?<Text style={t.body}>Notes: {r.notes}</Text>:null}
    <Text style={entry.error?t.error:t.body}>{entry.pending.length?`Saved on phone • ${entry.pending.length} update(s) waiting${entry.error?' • '+entry.error:''}`:'Synced'}</Text>{entry.error?.startsWith('Changed on another device.')&&<Action title="Review differences" disabled={busy||!canEdit} onPress={()=>void openReview(r.id)}/>}{!recordId&&<Action title="Edit Maintenance" secondary disabled={busy||!canEdit} onPress={()=>setDraft(r)}/>}</Card>})}
   {!recordId&&rows.some(e=>e.pending.length>0)?<Action title="Sync Maintenance" disabled={busy} onPress={()=>void sync()}/>:null}<Action title="Refresh History" secondary disabled={busy} onPress={()=>void refresh()}/><Action title={recordId?"Back to Home":"Back to Bicycle"} secondary disabled={recordId?false:busy} onPress={recordId?onClose:leave}/></>}
 </ScrollView>
}
const styles=StyleSheet.create({page:{...t.page,paddingTop:48},field:{gap:8},label:{color:c.ink,fontSize:15,fontWeight:'600'},input:{minHeight:52,borderColor:c.line,borderWidth:1,borderRadius:12,padding:14,fontSize:16,color:c.ink,backgroundColor:c.white},choices:{flexDirection:'row',flexWrap:'wrap',gap:8}})
