import { ends, sides, positionLabel } from '../../domain/garage/position'
import { useGarageDrafts } from './useGarageDrafts'
import { useEffect, useRef, useState } from 'react'
import { Alert, BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { DateField } from '../ui/DateField'
import { Action, Card, textStyles as t } from '../ui/Controls'
import { palette as c } from '../ui/theme'
import { createRideId } from '../../domain/rides/id'
import { CATEGORIES, cachedComponents, fetchComponents, removeComponent, saveComponent, type ComponentDraft, type ComponentRecord } from '../../services/garage/components'
import { recordingErrorMessage } from '../../services/location/backgroundRideLocation'

import {trackedComponentKm} from '../../domain/garage/componentUsage'
import {listLocalRides} from '../../services/rides/localRideStore'
import type {LocalRide} from '../../domain/rides/types'
export function ComponentScreen({userId,bikeId,bikeName,onClose,canEdit=true}:{userId:string;bikeId:string;bikeName:string;onClose:()=>void;canEdit?:boolean}){
 const [detailsOpen,setDetailsOpen]=useState(false)
 const [rows,setRows]=useState<ComponentRecord[]>([])
 const drafts=useGarageDrafts<ComponentDraft>(userId,'components/'+bikeId)
 const {draft,setDraft}=drafts
 const [status,setStatus]=useState('Loading components…'),[busy,setBusy]=useState(false)
 const [rides,setRides]=useState<LocalRide[]|null>(null)
 const usage=(row:ComponentRecord)=>{const km=(!row.active&&!row.removedAt)?null:trackedComponentKm(rides,userId,bikeId,row.trackedAt,row.removedAt);return km===null?'Component mileage: Unknown — tracking data unavailable':km.toFixed(2)+' km recorded since tracking began · synced rides on this phone'}
 const lock=useRef(false),alive=useRef(true)
 const refresh=async()=>{
  if(lock.current)return;lock.current=true;setBusy(true)
  try{
   const local=await listLocalRides().catch(()=>null);if(alive.current)setRides(local)
   const cached=await cachedComponents(userId,bikeId);if(alive.current)setRows(cached)
   try{const data=await fetchComponents(userId,bikeId);if(alive.current){setRows(data);setStatus('Components updated.')}}
   catch(e){if(alive.current)setStatus('Could not refresh: '+recordingErrorMessage(e)+'. Showing saved offline copy, if available.')}
  }catch(e){if(alive.current)setStatus('Offline copy unavailable: '+recordingErrorMessage(e))}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 useEffect(()=>{alive.current=true;void refresh();return()=>{alive.current=false}},[userId,bikeId])
 const leave=()=>{if(lock.current)return;if(draft){lock.current=true;setBusy(true);void drafts.keep().catch(()=>{if(alive.current)setStatus('Draft could not be saved. Keep editing open and retry Back.')}).finally(()=>{lock.current=false;if(alive.current)setBusy(false)})}else onClose()}
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{leave();return true});return()=>sub.remove()},[draft,onClose])
 const save=async()=>{
  if(!draft||lock.current)return;lock.current=true;setBusy(true);setStatus('Saving component…')
  try{await drafts.persist(draft);await saveComponent(userId,draft);try{await drafts.finish(draft)}catch{if(alive.current)setStatus('Component saved online. Draft cleanup failed; keep this form and retry.');return}if(alive.current){setRows(current=>[draft,...current.filter(row=>row.id!==draft.id)]);setDraft(null);setStatus('Component saved.');try{const latest=await fetchComponents(userId,bikeId);if(alive.current)setRows(latest)}catch{/* Server save succeeded; verified tracking start will appear on refresh. */}}}
  catch(e){if(alive.current)setStatus('Save not confirmed: '+recordingErrorMessage(e)+'. Keep this form and retry when online.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const remove=async(row:ComponentRecord)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setStatus('Removing component…')
  try{await removeComponent(userId,bikeId,row.id);if(alive.current){setRows(current=>current.map(v=>v.id===row.id?{...v,active:false,removedAt:null}:v));setStatus('Component removed. Its history remains available.');try{const latest=await fetchComponents(userId,bikeId);if(alive.current)setRows(latest)}catch{/* Exact server removal time not available offline. */}}}
  catch(e){if(alive.current)setStatus('Removal not confirmed: '+recordingErrorMessage(e)+'. Retry or refresh when online.')}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const blank=():ComponentDraft=>({id:createRideId(),itemId:createRideId(),bikeId,category:'other',brand:'',model:'',cost:'',notes:'',observation:'',installedOn:'',active:true,removedAt:null})
 const input=(label:string,field:'brand'|'model'|'cost'|'installedOn'|'notes'|'observation',max:number)=>field==='installedOn'?<DateField label={label} value={draft?.installedOn??''} disabled={busy} onChange={v=>setDraft(current=>current?{...current,installedOn:v}:current)} />:<View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={draft?.[field]??''} maxLength={max} editable={!busy} style={styles.input} multiline={field==='notes'||field==='observation'}  onChangeText={value=>setDraft(current=>current?{...current,[field]:value}:current)} /></View>
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
  <Text style={t.eyebrow}>GARAGE / {bikeName.toUpperCase()}</Text><Text style={t.title}>{draft?'Component details':'Components'}</Text><Text accessibilityLiveRegion="polite" style={t.body}>{status}</Text>
  <Text accessibilityLiveRegion="polite" style={t.body}>{drafts.status}</Text>
  {!drafts.ready ? <Action title="Retry draft storage" secondary onPress={()=>void drafts.retry()}/> : null}
  {!draft ? drafts.rows.map(entry=><Card key={entry.value.id}><Text style={t.heading}>Continue your draft</Text><Text style={t.body}>{entry.value.brand||entry.value.category} · {positionLabel(entry.value)} · Not confirmed online</Text>
   <Action title="Continue editing" disabled={busy||!canEdit} onPress={()=>setDraft(entry.value)}/>
   <Action title="Discard draft" secondary disabled={busy} onPress={()=>Alert.alert('Discard draft?','Confirmed component history will be kept.',[{text:'Keep draft',style:'cancel'},{text:'Discard draft',style:'destructive',onPress:()=>{void drafts.discard(entry).catch(()=>{if(alive.current)setStatus('Draft could not be removed. Retry.')})}}])}/>
  </Card>) : null}
  {draft?<><Card><Text style={t.heading}>Category: {draft.category.replace('_',' / ')}</Text><View style={styles.types}>{CATEGORIES.map(category=><Action key={category} title={(category===draft.category?'✓ ':'')+category.replace('_',' / ')} secondary={category!==draft.category} disabled={busy} onPress={()=>setDraft({...draft,category})}/>)}</View>
   <Text style={styles.label}>Installation position (optional)</Text><Text style={t.body}>Left and right as seated on the bicycle. Tap a selected position to clear it.</Text>
   <View style={styles.types}>{ends.map(v=><Action key={v} title={(draft.mountEnd===v?'✓ ':'')+(v==='front'?'Front':'Rear')} secondary={draft.mountEnd!==v} disabled={busy} onPress={()=>setDraft({...draft,mountEnd:draft.mountEnd===v?null:v})}/>)}</View>
   <View style={styles.types}>{sides.map(v=><Action key={v} title={(draft.mountSide===v?'✓ ':'')+(v==='left'?'Left':'Right')} secondary={draft.mountSide!==v} disabled={busy} onPress={()=>setDraft({...draft,mountSide:draft.mountSide===v?null:v})}/>)}</View>
   {input('Brand (optional)','brand',80)}{input('Model (optional)','model',80)}<Action title={detailsOpen?'Hide optional details':'Installation, cost and notes'} secondary onPress={()=>setDetailsOpen(!detailsOpen)}/>{detailsOpen && <>{input('Installation date (optional)','installedOn',10)}{input('Cost in KES (optional)','cost',12)}{input('Condition observation (optional)','observation',2000)}{input('Notes (optional)','notes',2000)}</>}</Card>
   <Text style={t.body}>Online saving requires internet. Drafts stay on this phone after local save confirmation. Leave unknown details blank.</Text><Text accessibilityLiveRegion="polite" style={t.body}>{status}</Text><Action title={busy?"Please wait…":"Save Component"} disabled={busy} onPress={()=>void save()}/><Action title="Back — keep draft" secondary disabled={busy} onPress={leave}/></>:
   <><Text style={t.body}>{canEdit ? "Keep an individual record for each component. Replacements have their own history." : "This bicycle is retired. Restore it to edit its component records."}</Text><Action title="Add Component" disabled={busy||!canEdit||!drafts.ready} onPress={()=>setDraft(blank())}/>
   {!rows.length?<Card><Text style={t.heading}>{busy?'Loading…':'No components recorded'}</Text><Text style={t.body}>Add a chain, brakes, tyres or another component when you know its details.</Text></Card>:null}
   {rows.map(row=><Card key={row.id}><Text style={t.heading}>{row.category.replace('_',' / ')} · {row.active?'Installed':'Removed'}</Text><Text style={styles.label}>{positionLabel(row)}</Text><Text style={t.body}>{[row.brand,row.model].filter(Boolean).join(' ')||'Brand and model not recorded'}</Text><Text style={t.body}>Installation date: {row.installedOn||'Not recorded'}</Text><Text style={t.body}>{usage(row)}</Text>{row.cost?<Text style={t.body}>Cost: KES {row.cost}</Text>:null}{row.observation?<Text style={t.body}>Observation: {row.observation}</Text>:null}{row.notes?<Text style={t.body}>Notes: {row.notes}</Text>:null}
   <Action title="Edit Component" secondary disabled={busy||!canEdit||!drafts.ready} onPress={()=>setDraft(drafts.rows.find(e=>e.value.id===row.id)?.value??row)}/>{row.active?<Action title="Remove Component" secondary disabled={busy||!canEdit||!drafts.ready} onPress={()=>Alert.alert('Remove component?','This keeps its history. Add the replacement as a separate component.',[{text:'Cancel',style:'cancel'},{text:'Remove',onPress:()=>void remove(row)}])}/>:null}</Card>)}
   <Action title="Refresh Components" secondary disabled={busy} onPress={()=>void refresh()}/><Action title="Back to Bicycle" secondary disabled={busy} onPress={leave}/></>}
 </ScrollView>
}
const styles=StyleSheet.create({page:{...t.page,paddingTop:48},field:{gap:8},label:{color:c.ink,fontSize:15,fontWeight:'600'},input:{minHeight:52,borderColor:c.line,borderWidth:1,borderRadius:12,padding:14,fontSize:16,color:c.ink,backgroundColor:c.white},types:{flexDirection:'row',flexWrap:'wrap',gap:8}})
