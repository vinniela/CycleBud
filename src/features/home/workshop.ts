import type {MaintenanceEntry} from '../../services/garage/maintenance'
export function workshop(rows:MaintenanceEntry[], bikeId:string, today:string) {
  const records=rows.map(e=>e.record).filter(r=>r.bikeId===bikeId)
  const open=records.filter(r=> !['completed','stopped'].includes(r.status)).sort((a,b)=>
    (a.dueOn||'9999').localeCompare(b.dueOn||'9999') || a.updatedAt.localeCompare(b.updatedAt) || a.id.localeCompare(b.id))
  const record=open[0]
  if(!record)return {id:null, text:records.length?'No open tasks saved on this phone.':'No maintenance records on this phone.'}
  const when=record.dueOn?(record.dueOn<today?'Overdue · ':record.dueOn===today?'Due today · ':'Due ')+record.dueOn:'No due date'
  return {id:record.id,text:record.title+' · '+when}
}
export function localDay(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
