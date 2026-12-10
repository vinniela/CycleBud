// Cached identity enables device-local access only; it never authorizes cloud work.
export function startupGate<T>(lookup:()=>Promise<T|null>, offline:()=>Promise<T|null>, show:(session:T|null)=>void, stalled:()=>void, failed:()=>void, waitMs=3000){
 let open=true, authoritative=false, checking=false, emptyConfirmed=false
 const publish=(value:T|null)=>{if(!open)return;authoritative=true;clearTimeout(timer);show(value)}
 const fallback=(allowEmpty=false)=>{
  if(!open||authoritative)return
  emptyConfirmed=emptyConfirmed||allowEmpty
  if(checking)return
  checking=true;stalled()
  void offline().then(value=>{if(open&&!authoritative){if(value)show(value);else if(emptyConfirmed)publish(null)}})
   .catch(()=>{if(open&&!authoritative)failed()}).finally(()=>{checking=false})
 }
 const timer=setTimeout(()=>fallback(),waitMs)
 void lookup().then(value=>{if(!open||authoritative)return;if(value)publish(value);else fallback(true)})
  .catch(()=>{if(!open||authoritative)return;failed();clearTimeout(timer);fallback()})
 return {event(value:T|null,event='SIGNED_OUT'){
  if(event==='INITIAL_SESSION'){if(!authoritative){if(value)publish(value);else fallback(true)};return}
  if(value||event==='SIGNED_OUT')publish(value)
 },close(){open=false;clearTimeout(timer)}}
}
