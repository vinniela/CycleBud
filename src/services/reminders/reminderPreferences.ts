import AsyncStorage from '@react-native-async-storage/async-storage'
import { DEFAULT_REMINDER, type ReminderConfig } from '../../domain/reminders/pauseReminder'
const key=(userId:string)=>`@cyclebud/pause-reminder/preferences/${userId}/v1`
export async function loadReminderConfig(userId:string):Promise<ReminderConfig>{
  const raw=await AsyncStorage.getItem(key(userId))
  try {const p=raw?JSON.parse(raw):{};return {enabled:p.enabled===true,interval:['once',60000,120000,300000].includes(p.interval)?p.interval:120000,method:['notification','vibration','both'].includes(p.method)?p.method:'both'}} catch {return {...DEFAULT_REMINDER}}
}
export async function saveReminderConfig(userId:string,config:ReminderConfig):Promise<void>{await AsyncStorage.setItem(key(userId),JSON.stringify(config))}
