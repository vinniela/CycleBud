import * as Location from 'expo-location'
import type { RidePoint } from '../../domain/rides/types'

export type StopLocationWatch = () => void

export async function requestRideLocationPermission(): Promise<boolean> {
  const response = await Location.requestForegroundPermissionsAsync()
  return response.status === 'granted'
}

export async function startForegroundRideLocationWatch(
  onPoint: (point: RidePoint) => void,
  onError?: (message: string) => void
): Promise<StopLocationWatch> {
  const permission = await Location.getForegroundPermissionsAsync()
  if (permission.status !== 'granted') {
    throw new Error('Foreground location permission has not been granted.')
  }

  const subscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 0,
      timeInterval: 3000
    },
    location => {
      onPoint({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        timestamp: location.timestamp,
        accuracyM: location.coords.accuracy,
        altitudeM: location.coords.altitude,
        speedMps: location.coords.speed
      })
    },
    onError
  )

  return () => subscription.remove()
}
