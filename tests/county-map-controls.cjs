const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,f)
const {countyMapHtml}=require('../src/features/maps/countyMapHtml.ts')
const bounds={isValid:()=>true,pad(){return this},extend(){return this}}
const active=new Set(),lines=[],controls={},messages=[];let fitCalls=0,context
const map={setView(){return this},hasLayer:x=>active.has(x),removeLayer:x=>active.delete(x),fitBounds(){fitCalls++},invalidateSize(){}}
const layer=()=>({addTo(){active.add(this);return this},on(_,fn){this.click=fn;return this},bindTooltip(){return this},getBounds:()=>bounds})
const document={createElement:()=>({}),getElementById:id=>controls[id]??(controls[id]={checked:id!=='heat',value:'',children:[],appendChild(x){this.children.push(x)}})}
const heatDots=[];const L={circleMarker(pt){const x=layer();heatDots.push(x);return x},map:()=>map,featureGroup(items){const x=layer();if(!items)context=x;return x},geoJSON:()=>layer(),polyline(points){const x=layer();x.points=points;lines.push(x);return x}}
const paths=[{id:'ride-a',segments:[[[1,2],[3,4]],[[5,6],[7,8]]],legacy:false},{id:'ride-b',segments:[[[1,2],[11,12]]],legacy:false}]
const html=countyMapHtml({type:'Polygon'},paths,[{code:'1',name:'Neighbor',boundary:{}}]);const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1]
vm.runInNewContext(script,{L,document,window:{addEventListener(){},ReactNativeWebView:{postMessage:x=>messages.push(x)}}})
assert.equal(messages.length,0);assert.equal(lines.length,3,'Break-separated traces remain separate lines');assert.equal(controls.ride.children.length,2)
controls.heat.checked=true;controls.heat.onchange();assert.equal(heatDots.length,1);assert(active.has(heatDots[0]));
controls.ride.value='ride-a';controls.ride.onchange();assert(!active.has(heatDots[0]));assert(active.has(lines[0]));assert(active.has(lines[1]));assert(!active.has(lines[2]));assert.match(controls.evidence.textContent,/not verified/)
controls.traces.checked=false;controls.traces.onchange();assert(lines.every(x=>!active.has(x)))
controls.traces.checked=true;controls.traces.onchange();assert(active.has(lines[0]));assert(!active.has(lines[2]))
controls.ride.value='';controls.ride.onchange();assert(lines.every(x=>active.has(x)))
lines[2].click();assert.equal(controls.ride.value,'ride-b');assert(!active.has(lines[0]));assert(active.has(lines[2]))
controls.neighbors.checked=false;controls.neighbors.onchange();assert(!active.has(context));controls.neighbors.checked=true;controls.neighbors.onchange();assert(active.has(context));assert(fitCalls>=3)
assert(!html.includes('fetch('));console.log('PASS map ride selection, path click, layer toggles, focus bounds and preservation of separated GPS segments')
