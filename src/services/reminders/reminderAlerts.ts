import * as Notifications from 'expo-notifications'
import { Platform, Vibration } from 'react-native'
import type { ReminderConfig } from '../../domain/reminders/pauseReminder'
const identifier=(rideId:string)=>`pause-reminder-${rideId}`
export async function prepareReminderAlerts(requestPermission=false):Promise<boolean>{
  if(Platform.OS!=='android') return false // Initial test implementation is Android-only.
  for(const vibration of [false,true]) await Notifications.setNotificationChannelAsync(vibration?'pause-movement-both':'pause-movement-quiet',{
    name:vibration?'Paused ride movement + vibration':'Paused ride movement',importance:Notifications.AndroidImportance.DEFAULT,
    sound:null,enableVibrate:vibration,vibrationPattern:vibration?[0,180]:undefined
  })
  await Notifications.setNotificationCategoryAsync('paused-ride', [{identifier:'OPEN_RIDE',buttonTitle:'Resume Ride',options:{opensAppToForeground:true}}])
  let status=await Notifications.getPermissionsAsync()
  if(requestPermission&&!status.granted)status=await Notifications.requestPermissionsAsync()
  return status.granted
}
export async function dismissReminder(rideId:string):Promise<void>{
  await Promise.allSettled([Notifications.cancelScheduledNotificationAsync(identifier(rideId)),Notifications.dismissNotificationAsync(identifier(rideId))])
}
export async function requestReminderAlert(rideId:string,episode:string,config:ReminderConfig):Promise<{requested:boolean;presented:boolean|null}>{
  if(config.method==='vibration') {Vibration.vibrate(180);return {requested:true,presented:null}}
  if(!(await Notifications.getPermissionsAsync()).granted)return {requested:false,presented:false}
  const id=await Notifications.scheduleNotificationAsync({identifier:identifier(rideId),content:{
    title:'Ride still paused',body:'Movement detected. Return to your ride when safely stopped.',
    categoryIdentifier:'paused-ride',data:{kind:'pause_reminder',rideId,episode},sound:false
  },trigger:{channelId:config.method==='both'?'pause-movement-both':'pause-movement-quiet'}})
  let presented:boolean|null=null
  try {presented=(await Notifications.getPresentedNotificationsAsync()).some(n=>n.request.identifier===id)}catch{}
  return {requested:true,presented}
}
Notifications.setNotificationHandler({handleNotification:async notification=>({
  shouldShowBanner:notification.request.content.data?.kind==='pause_reminder',
  shouldShowList:notification.request.content.data?.kind==='pause_reminder',shouldPlaySound:false,shouldSetBadge:false
})})
