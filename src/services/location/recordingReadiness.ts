import { PermissionsAndroid, Platform } from 'react-native'
import * as Location from 'expo-location'

export type NotificationAccess = 'granted' | 'denied' | 'check-settings' | 'not-applicable'
export async function notificationAccess(request = false): Promise<NotificationAccess> {
  if (Platform.OS !== 'android') return 'not-applicable'
  // Earlier Android versions still allow notifications to be disabled in Settings.
  if (Number(Platform.Version) < 33) return 'check-settings'
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
  if (await PermissionsAndroid.check(permission)) return 'granted'
  if (!request) return 'denied'
  return await PermissionsAndroid.request(permission) === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied'
}
export async function readRecordingReadiness() {
  const [foreground, background, enabled, notifications] = await Promise.all([
    Location.getForegroundPermissionsAsync(), Location.getBackgroundPermissionsAsync(),
    Location.hasServicesEnabledAsync(), notificationAccess()
  ])
  return {
    location: !enabled ? 'Phone location is off' : foreground.status !== 'granted' ? 'Location permission needed'
      : Platform.OS === 'android' && foreground.android?.accuracy !== 'fine' ? 'Precise location needs checking'
      : background.status !== 'granted' ? 'Background location permission needed' : 'Location permissions granted',
    notifications
  }
}
export type RecordingReadiness = Awaited<ReturnType<typeof readRecordingReadiness>>
