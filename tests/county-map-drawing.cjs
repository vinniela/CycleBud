const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,f)
const {countyMapHtml}=require('../src/features/maps/countyMapHtml.ts')
function draw(boundary,paths,neighbors=[]){
 const html=countyMapHtml(boundary,paths,neighbors);assert(!html.includes('L.tileLayer('))
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
 let ready=false,fit=false,drawn=0,selectedExtended=false,padded=0,error=false,clicked
 const buttons={},messages=[]
 const bounds={extend(){selectedExtended=true;return this},pad(p){padded=p;return this},isValid(){return Boolean(boundary)}}
 const map={setView(){ready=true;return this},fitBounds(){assert(ready);fit=true},invalidateSize(){}}
 const ctx={L:{featureGroup(){return {addTo(){return this},getBounds(){return {isValid(){return neighbors.length>0}}}}},map(){return map},geoJSON(){return {addTo(){assert(ready);return this},on(event,callback){clicked=callback;return this},bindTooltip(){return this},getBounds(){return bounds}}},polyline(){return {addTo(){assert(ready);drawn++;return this},on(){return this}}}},document:{createElement(){return {}},getElementById(id){return buttons[id]??(buttons[id]={appendChild(){}})}},window:{addEventListener(){},ReactNativeWebView:{postMessage(value){messages.push(value);if(value==='error')error=true}}}}
 vm.runInNewContext(scripts.at(-1)[1],ctx)
 assert(ready);assert.equal(selectedExtended,false,'Initial framing must not use whole neighbor extents')
 if(boundary){assert(!error);assert.equal(padded,.08)}else assert(error)
 if(neighbors.length){clicked();assert.equal(JSON.parse(messages.at(-1)).code,neighbors[0].code);buttons.context.onclick();assert(selectedExtended)}
 return {fit,drawn}
}
const boundary={type:'Polygon',coordinates:[[[36.7,-1.3],[36.9,-1.3],[36.9,-1.2],[36.7,-1.3]]]}
assert.deepEqual(draw(boundary,[{id:'a',legacy:false,segments:[[[-1.3,36.7],[-1.2,36.8]]]}]),{fit:true,drawn:1})
assert.deepEqual(draw(boundary,[]),{fit:true,drawn:0});assert.deepEqual(draw(null,[]),{fit:false,drawn:0})
assert.deepEqual(draw(boundary,[],[{code:'022',name:'Kiambu',boundary}]),{fit:true,drawn:0})
console.log('PASS selected-county framing, explicit context fit, safe neighbor click payload, recorded traces, no-ride and missing-boundary states, no street tiles')
