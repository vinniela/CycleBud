import Storage from '@react-native-async-storage/async-storage'
export const categories=['Café','Scenic view','Water refill','Bike shop','Trailhead'] as const
export type Place={name:string;county:string;category:typeof categories[number];lat:number;lng:number}
const key=(owner:string)=>{if(!owner.trim())throw Error('Account unavailable.');return '@cyclebud/private-places/v1/'+encodeURIComponent(owner)}
function valid(p:Place){return p&&typeof p.name==='string'&&!!p.name.trim()&&p.name.length<=80&&typeof p.county==='string'&&!!p.county.trim()&&p.county.length<=60&&categories.includes(p.category)&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=85&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180}
export async function listPlaces(owner:string):Promise<Place[]>{
 const raw=await Storage.getItem(key(owner));if(raw===null)return []
 const rows=JSON.parse(raw);if(!Array.isArray(rows)||!rows.every(valid))throw Error('Saved places could not be read.');return rows
}
let queue=Promise.resolve()
export function changePlace(owner:string,p:Place,remove=false){
 const op=queue.then(async()=>{if(!valid(p))throw Error('Enter a name, county and valid map position.')
 const rows=await listPlaces(owner)
 const same=(r:Place)=>r.lat===p.lat&&r.lng===p.lng&&r.name===p.name
 if(!remove&&rows.some(r=>r.name.trim().toLowerCase()===p.name.trim().toLowerCase()&&Math.hypot(r.lat-p.lat,(r.lng-p.lng)*Math.cos(p.lat*Math.PI/180))<0.001))throw Error('You already saved a place with this name near this pin.')
 const next=remove?rows.filter(r=>!same(r)):[p,...rows];await Storage.setItem(key(owner),JSON.stringify(next));return next})
 queue=op.then(()=>{},()=>{});return op
}
