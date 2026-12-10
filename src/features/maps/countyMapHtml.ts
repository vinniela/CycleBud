import { leafletCss,leafletJs } from './leafletBundle'
import type { CountyPath,CountyNeighbor } from '../../services/passport/countyExploration'
export function countyMapHtml(boundary:unknown,paths:CountyPath[],neighbors:CountyNeighbor[]=[]):string{
 const payload=JSON.stringify({boundary,paths,neighbors}).replace(/</g,'\\u003c')
 return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><style>${leafletCss}html,body,#map{height:100%;margin:0;background:#eef2ed}#note{position:absolute;z-index:1000;top:10px;left:55px;right:10px;background:white;font:12px Arial;padding:8px;display:none}#fit{position:absolute;z-index:1000;left:12px;bottom:28px;background:white;padding:10px;border:1px solid #777;border-radius:6px}#layers{position:absolute;z-index:1000;right:10px;top:10px;max-width:70%;background:white;padding:10px;border-radius:8px;font:13px Arial}#layers label{display:block;margin:8px 0}#layers select{max-width:100%;min-height:44px}#evidence{margin-top:6px;max-width:230px}#context{position:absolute;z-index:1000;right:12px;bottom:28px;background:white;padding:10px;border:1px solid #777;border-radius:6px}</style></head><body><div id="map"></div><div id="note"></div><details id="layers"><summary style="min-height:44px;line-height:44px">Map controls</summary><label><input id="traces" type="checkbox" checked> Recorded paths</label><label><input id="neighbors" type="checkbox" checked> Neighbor boundaries</label><label><input id="heat" type="checkbox"> Repeated ride locations</label><small>Orange: 2–3 rides · Red: 4+ rides. Approximate areas from loaded, non-legacy traces; nearby roads may overlap.</small><div id="heatStatus" role="status"></div><label for="ride">Inspect a ride contribution</label><select id="ride" aria-label="Inspect a ride contribution"><option value="">All loaded rides</option></select><div id="evidence" role="status">Green paths are recorded traces, not matched roads.</div></details><button id="fit">Fit county</button><button id="context">Neighbor context</button><script>${leafletJs}</script><script>(function(){try{
const data=${payload};const map=L.map('map',{preferCanvas:true,attributionControl:false}).setView([0,0],1);
const context=L.featureGroup().addTo(map);
data.neighbors.forEach(function(n){const layer=L.geoJSON(n.boundary,{style:{color:'#89978e',weight:1,fillOpacity:0.02}}).addTo(context);layer.on('click',function(){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({type:'county_selected',code:n.code}))});layer.bindTooltip(function(){const el=document.createElement('span');el.textContent=n.name;return el},{permanent:true,direction:'center',interactive:false})});
const border=L.geoJSON(data.boundary,{style:{color:'#337bad',weight:2,fillOpacity:0.04}}).addTo(map);
const traceLayers=[];
const rideSelect=document.getElementById('ride'),evidence=document.getElementById('evidence');
data.paths.forEach(function(p,index){
 const option=document.createElement('option');option.value=p.id;option.textContent='Ride '+(index+1)+' · '+p.id.slice(0,8);rideSelect.appendChild(option);
 p.segments.forEach(function(line){if(line.length>1){const layer=L.polyline(line,{color:p.legacy?'#b77924':'#127b50',weight:4,opacity:0.8,dashArray:p.legacy?'5 6':undefined}).addTo(map);traceLayers.push({id:p.id,layer:layer});layer.on('click',function(){rideSelect.value=p.id;showSelection(true)})}})
});
function showSelection(focus){
 const id=rideSelect.value,visible=document.getElementById('traces').checked;
 const selected=[];traceLayers.forEach(function(entry){const show=visible&&(!id||entry.id===id);if(show){if(!map.hasLayer(entry.layer))entry.layer.addTo(map);selected.push(entry.layer)}else if(map.hasLayer(entry.layer))map.removeLayer(entry.layer)});
 evidence.textContent=id?'Ride '+id+' · recorded trace only. Road category and unique coverage are not verified.':data.paths.length+' loaded ride contributions. Repeated journeys remain separate; no road matching has been applied.';
 paintHeat();
 if(focus&&selected.length){const bounds=L.featureGroup(selected).getBounds();if(bounds.isValid())map.fitBounds(bounds,{padding:[24,24],maxZoom:16})}
}
const heat=document.getElementById('heat');let dots=[];
function paintHeat(){
 dots.forEach(function(dot){map.removeLayer(dot)});dots=[];
 const status=document.getElementById('heatStatus');status.textContent='';
 if(!heat.checked)return;
 if(rideSelect.value||!document.getElementById('traces').checked){status.textContent='Show recorded paths and select All loaded rides to compare visits.';return}
 const cells=new Map();
 data.paths.forEach(function(p){if(p.legacy)return;p.segments.forEach(function(line){line.forEach(function(pt){
 const a=Math.floor(pt[0]*2000),b=Math.floor(pt[1]*2000),key=a+','+b;let c=cells.get(key);
 if(!c){c={point:pt,ids:new Set()};cells.set(key,c)}c.ids.add(p.id)
 })})});
 cells.forEach(function(c){if(c.ids.size>=2)dots.push(L.circleMarker(c.point,{radius:5,stroke:false,fillColor:c.ids.size>=4?'#af252b':'#ec8722',fillOpacity:0.8,interactive:false}).addTo(map))})
 if(!dots.length)status.textContent="No repeated areas found in the loaded traces.";
}
heat.onchange=paintHeat;
rideSelect.onchange=function(){showSelection(true)};
document.getElementById('traces').onchange=function(){showSelection(false)};
document.getElementById('neighbors').onchange=function(){if(this.checked)context.addTo(map);else map.removeLayer(context)};

function fit(){const b=border.getBounds();if(b.isValid())map.fitBounds(b.pad(0.08),{padding:[16,16],maxZoom:14});else if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage('error')}
function fitContext(){const b=border.getBounds();if(context.getBounds().isValid())b.extend(context.getBounds());if(b.isValid())map.fitBounds(b,{padding:[16,16],maxZoom:13})}
document.getElementById('fit').onclick=fit;document.getElementById('context').onclick=fitContext;fit();
window.addEventListener('resize',function(){map.invalidateSize()});
}catch(e){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage('error')}})();</script></body></html>`
}
