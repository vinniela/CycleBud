// iOS retains the existing Expo recording implementation.
export * from './expoRideLocation'
import type { LocalRide } from '../../domain/rides/types'
export async function nativeRecordingReport(_seed:LocalRide):Promise<unknown>{return null}

export async function removeEmptyNativeRide(_seed:LocalRide):Promise<void>{throw Error('Native cleanup is only supported on Android.')}
