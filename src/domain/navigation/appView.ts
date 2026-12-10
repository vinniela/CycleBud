import type { LocalRide } from '../rides/types'
import type { CountyAnalysis } from '../../services/passport/countyAnalysis'
export type RootSection = 'home' | 'explore' | 'profile' | 'community' | 'market'
export type AppView =
  | { name: RootSection }
  | { name:'workshop'; bikeId:string; bikeName:string; recordId:string }
  | { name: 'sync' }
  | { name: 'settings'; firstUse: boolean; returnRide?: LocalRide; returnTo?: 'home' | 'history' | 'sync'; origin?: RootSection; historyOrigin?: RootSection }
  | { name: 'counties'; origin?: RootSection }
  | { name: 'cloud'; origin?: RootSection }
  | { name: 'countyMap'; code: string; countyName: string; summaries?: CountyAnalysis[]; summaryAsOf?: string; origin?: RootSection }
  | { name: 'history'; origin?: RootSection }
  | { name: 'garage'; choosing: boolean; origin?: RootSection; returnRide?: LocalRide }
  | { name: 'ride'; initialRide: LocalRide | null; returnTo?: 'home' | 'history' | 'sync'; historyOrigin?: RootSection }
export function restoredView(current: AppView, ride: LocalRide, coldStart: boolean): AppView {
  if (current.name === 'ride' && current.initialRide?.id === ride.id) return current
  // Respect a screen the rider deliberately opened while the initial storage read was pending.
  return coldStart && current.name === 'home' ? { name: 'ride', initialRide: ride } : current
}
export function backView(view: AppView): AppView {
  switch (view.name) {
    case 'countyMap': return { name: 'counties', origin: view.origin }
    case 'counties': return { name: view.origin ?? 'explore' }
    case 'cloud': return { name: 'history', origin: view.origin ?? 'profile' }
    case 'history': return { name: view.origin ?? 'profile' }
    case 'garage': return view.returnRide?.lifecycle === 'ready' ? { name: 'ride', initialRide: view.returnRide } : { name: view.origin ?? 'profile' }
    case 'settings': return view.returnRide
      ? { name: 'ride', initialRide: view.returnRide, returnTo: view.returnTo, historyOrigin: view.historyOrigin }
      : { name: view.origin ?? 'profile' }
    case 'ride': return view.returnTo === 'sync' ? { name: 'sync' } : view.returnTo === 'history' ? { name: 'history', origin: view.historyOrigin ?? 'profile' } : { name: 'home' }
    case 'sync': return { name: 'profile' }
    default: return { name: 'home' }
  }
}

