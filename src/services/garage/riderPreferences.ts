import AsyncStorage from '@react-native-async-storage/async-storage'
export type RiderPreferences = { primaryBikeId: string | null; usePrimary: boolean; setupReviewed: boolean }
const key=(userId:string)=>`@cyclebud/preferences/v1/${userId}`
const defaults=():RiderPreferences=>({primaryBikeId:null,usePrimary:true,setupReviewed:false})
export async function loadRiderPreferences(userId:string):Promise<RiderPreferences>{
 const raw=await AsyncStorage.getItem(key(userId));if(!raw)return defaults()
 try { const p=JSON.parse(raw);return {primaryBikeId:typeof p.primaryBikeId==='string'?p.primaryBikeId:null,usePrimary:p.usePrimary!==false,setupReviewed:p.setupReviewed===true} } catch{return defaults()}
}
let writes:Promise<unknown>=Promise.resolve()
export function updateRiderPreferences(userId:string,patch:Partial<RiderPreferences>):Promise<RiderPreferences>{
 const next=writes.then(async()=>{const p={...await loadRiderPreferences(userId),...patch};await AsyncStorage.setItem(key(userId),JSON.stringify(p));return p})
 writes=next.catch(()=>undefined);return next
}
