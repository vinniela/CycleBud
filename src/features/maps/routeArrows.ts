/** Exact browser-side geometry algorithm. Tests execute this same source in a VM.
 * Input is projected route geometry (x right, y down), never compass headings.
 * Output is split by recorded segments; gaps/pauses/restarts are not input.
 */
export const routeArrowPlacement = `
function routeArrowPositions(segments, spacing, limit) {
  spacing=Math.max(70,spacing||110); limit=Math.min(120,limit||120);
  var result=[];
  segments.forEach(function(points){
    if(points.length<2||result.length>=limit)return;
    var distances=[0];
    for(var i=1;i<points.length;i++){
      var dx=points[i][0]-points[i-1][0],dy=points[i][1]-points[i-1][1];
      distances.push(distances[i-1]+Math.sqrt(dx*dx+dy*dy));
    }
    var total=distances[distances.length-1];
    if(!Number.isFinite(total)||total<70)return;
    function at(d){
      var lo=1,hi=distances.length-1;
      while(lo<hi){var mid=(lo+hi)>>1;if(distances[mid]<d)lo=mid+1;else hi=mid;}
      var length=distances[lo]-distances[lo-1],f=length?(d-distances[lo-1])/length:0;
      return [points[lo-1][0]+(points[lo][0]-points[lo-1][0])*f,points[lo-1][1]+(points[lo][1]-points[lo-1][1])*f];
    }
    for(var distance=Math.min(spacing/2,total/2);distance<total-24&&result.length<limit;distance+=spacing){
      if(distance<24)continue;
      var before=at(distance-12),center=at(distance),after=at(distance+12);
      var ax=center[0]-before[0],ay=center[1]-before[1],bx=after[0]-center[0],by=after[1]-center[1];
      var dot=ax*bx+ay*by,denom=Math.sqrt((ax*ax+ay*ay)*(bx*bx+by*by));
      if(!denom||dot/denom<0.55)continue; // Skip tight corners and noisy reversals.
      var dx=after[0]-before[0],dy=after[1]-before[1],length=Math.sqrt(dx*dx+dy*dy);
      if(length<8)continue;
      var ux=dx/length,uy=dy/length;
      // Small lateral offset separates opposite directions on an out-and-back.
      var x=center[0]-uy*3,y=center[1]+ux*3;
      var candidate={tip:[x+ux*4,y+uy*4],left:[x-ux*4-uy*3,y-uy*4+ux*3],right:[x-ux*4+uy*3,y-uy*4-ux*3]};
      if(result.some(function(a){return Math.hypot(a.tip[0]-candidate.tip[0],a.tip[1]-candidate.tip[1])<5}))continue;
      result.push(candidate);
    }
  });
  return result;
}
`
export const routeArrowOverlay = routeArrowPlacement + `
const directionLayer=L.layerGroup().addTo(map);
function updateRouteArrows(){
  directionLayer.clearLayers();
  const projected=route.segments.map(segment=>segment.map(p=>{const s=map.latLngToLayerPoint(p);return [s.x,s.y]}));
  routeArrowPositions(projected,110,120).forEach(arrow=>{
    const latLngs=[arrow.left,arrow.tip,arrow.right].map(p=>map.layerPointToLatLng(L.point(p[0],p[1])));
    L.polyline(latLngs,{color:'#f6fff9',weight:4,opacity:0.95,interactive:false,smoothFactor:0}).addTo(directionLayer);
    L.polyline(latLngs,{color:'#0b4f35',weight:2,opacity:1,interactive:false,smoothFactor:0}).addTo(directionLayer);
  });
}
map.on('zoomend moveend',updateRouteArrows);
updateRouteArrows();
`
