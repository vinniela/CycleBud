export type Coordinate=[number,number]
export function validCoordinate(p:unknown):p is Coordinate{return Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85}
export function directionsUrl(token:string,from:Coordinate,to:Coordinate){
 if(!token.startsWith('pk.'))throw Error('Configure a public Mapbox token (pk.). Never use a secret token in the app.')
 if(!validCoordinate(from)||!validCoordinate(to))throw Error('Invalid destination or start location.')
 return 'https://api.mapbox.com/directions/v5/mapbox/cycling/'+from.join(',')+';'+to.join(',')+'?geometries=geojson&overview=full&steps=true&access_token='+encodeURIComponent(token)
}
export type Route={distance:number;duration:number;geometry:{type:'LineString';coordinates:Coordinate[]};legs:{steps:{distance:number;maneuver:{instruction:string;location:Coordinate}}[]}[]}
export function parseRoute(body:any):Route{
 const r=body?.routes?.[0]
 if(body?.code!=='Ok'||!r||!Number.isFinite(r.distance)||r.distance<0||!Number.isFinite(r.duration)||r.duration<0||r.geometry?.type!=='LineString'||!Array.isArray(r.geometry.coordinates)||r.geometry.coordinates.length<2||!r.geometry.coordinates.every(validCoordinate)||!Array.isArray(r.legs)||!r.legs.length||!r.legs.every((l:any)=>Array.isArray(l.steps)&&l.steps.every((s:any)=>typeof s.maneuver?.instruction==='string'&&validCoordinate(s.maneuver.location))))throw Error('No usable cycling route returned. Recording is unaffected.')
 return r
}
export function fixIsFresh(fixAt:number,accuracy:number|null,now=Date.now()){return Number.isFinite(fixAt)&&now>=fixAt&&now-fixAt<=10000&&accuracy!=null&&Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=30}
