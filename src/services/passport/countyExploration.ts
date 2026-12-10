import { supabase } from '../supabase/client'
import { NetworkDeadline } from '../network/networkDeadline'
import { geometrySegments } from '../../domain/rides/cloudRide'
export type CountyPath={id:string;legacy:boolean;segments:[number,number][][]}
export type CountyNeighbor={code:string;name:string;boundary:unknown}
export type CountyMapPage={neighbors:CountyNeighbor[];boundary:unknown;paths:CountyPath[];cursor:string|null;more:boolean}
export async function getCountyMapPage(code:string,after?:string):Promise<CountyMapPage>{
 const {data,error}=await new NetworkDeadline().run(signal=>supabase.rpc('county_exploration_v1',{p_county_code:code,p_after:after}).abortSignal(signal))
 if(error)throw error
 if(!data||typeof data!=='object'||Array.isArray(data)||!Array.isArray(data.paths))throw new Error('County boundary or account access is unavailable.')
 const paths:CountyPath[]=[]
 for(const p of data.paths){if(!p||typeof p!=='object'||Array.isArray(p)||typeof p.ride_id!=='string')throw new Error('County map response is incomplete.');paths.push({id:p.ride_id,legacy:p.legacy===true,segments:geometrySegments(p.geometry)})}
 const neighbors:CountyNeighbor[] = Array.isArray(data.neighbors) ? data.neighbors.flatMap(n => n && typeof n === 'object' && !Array.isArray(n) && typeof n.code === 'string' && typeof n.name === 'string' ? [{code:n.code,name:n.name,boundary:n.boundary}] : []) : []
 return {neighbors,boundary:data.boundary,paths,cursor:paths.at(-1)?.id??null,more:paths.length===25}
}

/** Cheap reference-data availability check; never a county denominator. */
export async function getRoadReferenceStatus():Promise<'no_data'|'unvalidated'>{
 const {count,error}=await new NetworkDeadline(12000).run(signal=>supabase.from('road_segments').select('osm_way_id',{head:true,count:'exact'}).abortSignal(signal))
 if(error)throw error
 if(count===null||count===undefined)throw new Error('Road data count unavailable.')
 return count===0?'no_data':'unvalidated'
}
