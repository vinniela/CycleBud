import type { CountyNeighbor } from '../../services/passport/countyExploration'
export type RoadReferenceStatus = 'loading' | 'no_data' | 'unvalidated' | 'unavailable'
/** Availability only. This flag cannot authorize a coverage number. */
export function roadReferenceMessage(status:RoadReferenceStatus):string {
  if(status==='loading')return 'Checking road reference data…'
  if(status==='no_data')return 'Road reference data is not available. Unique road coverage has not been calculated.'
  if(status==='unavailable')return 'Road reference data could not be checked. Your recorded paths and county totals remain available.'
  return 'Road reference data is present. County eligibility, matching and coverage still require validation.'
}
export function countySelectionMessage(raw:string,neighbors:readonly CountyNeighbor[]):CountyNeighbor|null {
  try {const value=JSON.parse(raw);if(value?.type!=='county_selected'||typeof value.code!=='string')return null
    return neighbors.find(n=>n.code===value.code)??null
  }catch{return null}
}
export function countyLoadMessage(error:unknown):string {
  const message=typeof error==='object'&&error!==null&&'message'in error?String(error.message):String(error)
  return /network|fetch|connection|host|timeout|timed out|offline/i.test(message)
    ? 'Connection unavailable. Previously loaded county data is kept; reconnect and retry.'
    : 'County data could not be refreshed. Previously loaded data is kept; retry or return to the county list.'
}
