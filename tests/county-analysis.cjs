const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const passport=[{county_code:'A',county_name:'Alpha',visited:false,total_distance_km:999},{county_code:'B',county_name:'Beta',visited:true},{county_code:'C',county_name:'Empty',visited:false}]
const r=(id,extra={})=>({id,user_id:'owner',status:'completed',geometry_point_count:3,...extra})
const c=(ride,county,km,extra={})=>({ride_id:ride,county_code:county,ride_km_in_county:km,user_id:'owner',...extra})
let rides=[r('one'),r('two'),r('draft',{status:'recording'}),r('missing',{geometry_point_count:0}),r('other',{user_id:'other'})]
let coverage=[c('one','A',1),c('one','B',2),c('two','A',0.5),c('one','A',1),c('draft','A',99),c('missing','A',99),c('other','A',99,{user_id:'other'}),c('two','B',NaN),c('two','C',0),c('unknown','A',99)]
let userId='owner',fail=false,calls=[]
const original=Module._load
Module._load=function(name,parent,main){
 if(name.endsWith('/client'))return {supabase:{auth:{async getUser(){return {data:{user:{id:userId}},error:null}}},from(table){
  const filters=[]
  const query={select(){return this},eq(k,v){filters.push([k,v]);return this},gte(){return this},order(){return this},async range(from,to){calls.push({table,from,to,filters});if(fail)return {error:Error('Offline')};return {data:(table==='rides_api'?rides:coverage).slice(from,Math.min(to+1,from+2)),error:null}}}
  return query
 }}}
 if(name==='./passport')return {async getPassportSummary(){return {rows:passport}}}
 return original.call(this,name,parent,main)
}
const {aggregateCounties,getCountyAnalysis}=require('../src/services/passport/countyAnalysis.ts')
;(async()=>{
 const a=aggregateCounties('owner',passport,rides,coverage)
 assert.deepEqual(a.map(x=>[x.code,x.distanceKm,x.rideCount,x.visited]),[['B',2,1,true],['A',1.5,2,false],['C',0,0,false]])
 const fetched=await getCountyAnalysis('owner');assert.deepEqual(fetched,a)
 assert(calls.filter(c=>c.table==='rides_api').length>=3);assert(calls.filter(c=>c.table==='ride_county_coverage').length>=5)
 for(const call of calls)assert(call.filters.some(([k,v])=>k==='user_id'&&v==='owner'))
 fail=true;await assert.rejects(getCountyAnalysis('owner'),/Offline/)
 fail=false;userId='other';await assert.rejects(getCountyAnalysis('owner'),/Sign in/)
 console.log('PASS county ledger: short segments accumulate, distinct rides deduplicate, incomplete/foreign/missing geometry excluded, Passport remains separate, empty county stays zero, reduced server page size is handled, network/auth errors reject totals')
})().catch(e=>{console.error(e);process.exitCode=1})
