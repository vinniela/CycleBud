import { routeArrowOverlay } from './routeArrows'
import { displayRoute } from '../../domain/rides/displayRoute'
import { speedMap } from '../../domain/rides/speedMap'
import type { RidePoint, RideBreak, LocalRide } from '../../domain/rides/types'
import { prepareRoute } from './routeData'
import { leafletCss, leafletJs } from './leafletBundle'

export function buildRouteHtml(points: readonly RidePoint[], breaks: readonly RideBreak[] = [], ride?: LocalRide, speedMode=false): string {
  // Payload contains validated numbers only. No ride titles, account IDs or
  // other user text is inserted into executable HTML.
  const route = ride ? displayRoute(ride) : prepareRoute(points, breaks)
  const heat = ride && speedMode ? speedMap(ride) : null
  const payload = JSON.stringify(route).replace(/</g, '\\u003c')
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://tile.openstreetmap.org; connect-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'">
<style>${leafletCss}
html,body,#map{height:100%;width:100%;margin:0}body{font-family:Arial,sans-serif;background:#eef2ed}
#map{background:#eef2ed}.leaflet-control-attribution{font-size:11px}
#notice{position:absolute;z-index:1000;top:12px;left:55px;right:12px;background:white;padding:8px;border-radius:6px;font-size:12px;display:none}
#fit{position:absolute;z-index:1000;left:12px;bottom:30px;background:white;border:1px solid #777;border-radius:5px;padding:10px;font-size:14px}
</style></head><body><div id="map" aria-label="Recorded ride route"></div><div id="notice" role="status"></div><button id="fit">Fit route</button>
<script>${leafletJs}</script><script>
(function(){
function report(value){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(value)}
try {
const route=${payload};
const heat=${JSON.stringify(heat)};
const map=L.map('map',{preferCanvas:true,attributionControl:true,worldCopyJump:true});
map.attributionControl.setPrefix(false);
const notice=document.getElementById('notice');
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
 maxZoom:19,keepBuffer:1,updateWhenIdle:true,
 attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
});
tiles.on('tileerror',function(){notice.textContent='Street map unavailable. The saved GPS trace is still shown.';notice.style.display='block'});
tiles.addTo(map);
route.segments.forEach(function(segment){
 if(segment.length>1)L.polyline(segment,{color:heat?'#89948f':'#127b50',weight:5,smoothFactor:0}).addTo(map);
 else L.circleMarker(segment[0],{radius:3,color:heat?'#89948f':'#127b50'}).addTo(map);
});
if(heat)heat.edges.forEach(function(edge){L.polyline(edge.coordinates,{color:edge.colour,weight:5,smoothFactor:0}).addTo(map)});
route.gaps.forEach(function(gap){L.polyline(gap,{color:'#b45c16',weight:3,dashArray:'6 8'}).addTo(map)});
route.pauses.forEach(function(gap){gap.forEach(function(p){L.circleMarker(p,{radius:5,color:'#64748b',fillOpacity:1}).addTo(map).bindTooltip('Pause boundary')})});
route.restarts.forEach(function(gap){gap.forEach(function(p){L.circleMarker(p,{radius:5,color:'#7c3aed',fillOpacity:1}).addTo(map).bindTooltip('Recorder restart')})});
const coordinates=route.coordinates;
if(coordinates.length){
 L.circleMarker(coordinates[0],{radius:9,color:'#fff',weight:3,fillColor:'#167847',fillOpacity:1}).addTo(map).bindTooltip('Start',{direction:'top'});
 if(coordinates.length>1)L.circleMarker(coordinates[coordinates.length-1],{radius:7,color:'#fff',weight:2,fillColor:'#b52c38',fillOpacity:1}).addTo(map).bindTooltip('Finish',{direction:'bottom'});
}
function fit(){if(coordinates.length)map.fitBounds(L.latLngBounds(coordinates),{padding:[32,32],maxZoom:16,animate:false});else map.setView([0,0],2)}
document.getElementById('fit').onclick=fit;
fit();
${routeArrowOverlay}
report('ready');
window.addEventListener('resize',function(){map.invalidateSize()});
}catch(error){report('error');document.getElementById('notice').textContent='Could not display this route.';document.getElementById('notice').style.display='block'}
})();</script></body></html>`
}
