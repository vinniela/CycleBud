import {useEffect,useRef,useState} from 'react'
import {AppState,ScrollView,Text,TextInput,View} from 'react-native'
import {Action,Card,textStyles as t} from '../ui/Controls'
import {page,decide,type Decision,type Item,type Mode} from './reviewApi'

type Result=Awaited<ReturnType<typeof page>>
function usePage(owner:string,mode:Mode,query='',revision=0){
 const [cursors,seek]=useState<string[]>([]),[tick,reload]=useState(0),[result,put]=useState<Result|null>(null),[error,say]=useState('')
 const after=cursors[cursors.length-1]
 const key=JSON.stringify([owner,mode,after,query,revision,tick])
 const [loaded,tag]=useState('')
 useEffect(()=>{let live=true;put(null);say('')
 page(owner,mode,after,query).then(v=>{if(live){put(v);tag(key)}}).catch(e=>{if(live){say(e instanceof Error?e.message:'Review data unavailable.');tag(key)}})
 return()=>{live=false}
 },[key])
 return {data:key===loaded?result:null,error:key===loaded?error:'',refresh:()=>{seek([]);reload(n=>n+1)},previous:cursors.length?()=>seek(v=>v.slice(0,-1)):undefined,next:result?.next&&key===loaded?()=>seek([...cursors,result.next!]):undefined}
}
function Pager({p}:{p:ReturnType<typeof usePage>}){
 return <View>{p.previous&&<Action secondary title="Previous page" onPress={p.previous}/ >}{p.next&&<Action secondary title="Next page" onPress={p.next}/>}</View>
}
function PlaceLabel({r}:{r:Item}){return <><Text style={t.heading}>{r.place_name}</Text><Text style={t.body}>{r.category} · {r.county}{'\n'}Pin: {r.lat}, {r.lng}</Text></>}
export function statusText(r:Item){
 switch(r.outcome){case 'approved':return 'Approved for the catalog. Not publicly listed.'
 case 'merged':return 'Merged with: '+(r.matched_name??'an approved place')+'.'
 case 'declined':return 'Declined · '+(r.reason??'Reason unavailable.')
 case 'pending':return 'Pending review.'
 default:return 'Status unavailable.'}
}
function Targets({owner,onPick}:{owner:string;onPick:(r:Item)=>void}){
 const [term,T]=useState(''),[query,Q]=useState('')
 return <><TextInput accessibilityLabel="Find an approved place" placeholder="Search name or county" value={term} maxLength={100} onChangeText={T}/><Action secondary title="Search approved places" onPress={()=>Q(term.trim())}/><TargetPage key={query} owner={owner} query={query} onPick={onPick}/></>
}
function TargetPage({owner,query,onPick}:{owner:string;query:string;onPick:(r:Item)=>void}){
 const p=usePage(owner,'targets',query)
 return <>{p.error?<><Text style={t.error}>{p.error}</Text><Action title="Retry matches" onPress={p.refresh}/></>:!p.data?<Text>Loading matches…</Text>:!p.data.rows.length?<Text>No approved places match.</Text>:p.data.rows.map(r=><Card key={r.id}><PlaceLabel r={r}/><Action secondary title={'Select '+r.place_name} onPress={()=>onPick(r)}/></Card>)}<Pager p={p}/></>
}
export function ReviewForm({owner,r,onDone,onCancel}:{owner:string;r:Item;onDone:(outcome:Decision)=>void;onCancel:()=>void}){
 const [action,A]=useState<Decision|null>(null),[reason,R]=useState(''),[target,T]=useState<Item|null>(null),[error,E]=useState(''),[busy,B]=useState(false)
 const lock=useRef(false),alive=useRef(false)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
 const send=async()=>{if(lock.current||!action||(action==='declined'&&!reason.trim())||(action==='merged'&&!target))return
 lock.current=true;B(true);E('');try{await decide(owner,r.id,action,action==='merged'?target!.id:undefined,action==='declined'?reason.trim():undefined);if(alive.current)onDone(action)}
 catch(e){if(alive.current)E(e instanceof Error?e.message:'Decision unconfirmed.')}finally{lock.current=false;if(alive.current)B(false)}}
 return <Card><Text style={t.eyebrow}>REVIEW SUGGESTION</Text><PlaceLabel r={r}/>
 <Text style={t.body}>Check that the pin identifies a public destination. Approval does not certify a cycling route or publish this place.</Text>
 {(['approved','merged','declined'] as const).map(v=><Action key={v} secondary={action!==v} disabled={busy} title={{approved:'Approve place',merged:'Merge duplicate',declined:'Decline suggestion'}[v]} onPress={()=>{A(v);E('')}}/>)}
 {action==='declined'&&<TextInput accessibilityLabel="Reason visible to rider" placeholder="Tell the rider why" value={reason} maxLength={400} editable={!busy} onChangeText={R}/>}
 {action==='merged'&&(target?<><Text>Merge into {target.place_name} · {target.county} ({target.lat}, {target.lng})</Text><Action secondary disabled={busy} title="Change match" onPress={()=>T(null)}/></>:<Targets owner={owner} onPick={T}/>)}
 {action&&<Action disabled={busy||(action==='declined'&&!reason.trim())||(action==='merged'&&!target)} title={busy?'Saving decision…':action==='approved'?'Confirm approval':action==='merged'?'Confirm merge':'Confirm decline'} onPress={()=>void send()}/>}
 {!!error&&<Text accessibilityLiveRegion="polite" style={t.error}>{error}</Text>}<Action secondary disabled={busy} title="Back to inbox" onPress={onCancel}/></Card>
}
export function DestinationReviews({owner,onClose}:{owner:string;onClose:()=>void}){
 const [mode,M]=useState<'mine'|'inbox'>('mine'),[selected,S]=useState<Item|null>(null),[message,say]=useState('')
 const p=usePage(owner,mode)
 const refreshRef=useRef(p.refresh);refreshRef.current=p.refresh
 useEffect(()=>{if(selected)return;const sub=AppState.addEventListener('change',state=>{if(state==='active')refreshRef.current()});return()=>sub.remove()},[selected])
 return <ScrollView contentContainerStyle={t.page} keyboardShouldPersistTaps="handled"><Action secondary title="Back to Explore" onPress={onClose}/>
 <Text style={t.title}>{mode==='mine'?'My submissions':'Reviewer inbox'}</Text>
 {!selected&&<><Text style={t.body}>{mode==='mine'?'Decisions on places you sent, including pins no longer saved on this phone.':'Pending suggestions from other riders. Select a pin to review.'}</Text>
 {mode==='mine'&&p.data?.reviewer&&<Action title="Open reviewer inbox" onPress={()=>{M('inbox');p.refresh();say('')}}/>}
 {mode==='inbox'&&<Action secondary title="My submissions" onPress={()=>{M('mine');p.refresh();say('')}}/>}
 <Action secondary title="Refresh status" onPress={()=>{p.refresh();say('')}}/></>}
 {!!message&&<Text accessibilityLiveRegion="polite">{message}</Text>}
 {selected?<ReviewForm owner={owner} r={selected} onCancel={()=>{S(null);p.refresh()}} onDone={v=>{S(null);say('Decision saved: '+v+'.');p.refresh()}}/>:p.error?<Text style={t.error}>Status unavailable. {p.error} Reconnect and refresh.</Text>:!p.data?<Text>Loading current status…</Text>:<>
 {!p.data.rows.length&&<Text>{mode==='mine'?'No submissions on this account.':'No pending suggestions to review.'}</Text>}
 {p.data.rows.map(r=><Card key={r.id}><PlaceLabel r={r}/>{mode==='mine'?<View><Text style={t.body}>{statusText(r)}</Text>{r.reviewed_at&&<Text style={t.body}>Reviewed {new Date(r.reviewed_at).toLocaleString()}</Text>}</View>:<Action title={'Review '+r.place_name} onPress={()=>{S(r);say('')}}/>}</Card>)}<Pager p={p}/></>}
 </ScrollView>
}
