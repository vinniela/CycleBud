import type { GarageResult, BikeActivity } from '../../services/garage/garage'

export function garageStatus(data: GarageResult): string {
  const messages: string[] = []
  if (data.profileError) messages.push('Bicycles could not refresh. Cached bicycles are available on this phone.')
  else messages.push('Bicycles updated.')
  if (data.activityError) messages.push(data.activitySource === 'cached'
    ? 'Totals could not refresh. Showing the last confirmed copy.'
    : 'Totals are unavailable. Refresh when online.')
  else messages.push('Totals include synced completed rides only.')
  if (data.cacheWarning) messages.push('An offline copy could not be saved or read. Keep the confirmed online result in mind before leaving.')
  return messages.join(' ')
}
export function garageTotalsLabel(totals: BikeActivity | undefined): string {
  return totals ? totals.distanceKm.toFixed(2) + ' km • ' + totals.rideCount + ' completed rides synced'
    : 'No confirmed total for this bicycle. Refresh when online.'
}
export function garageAsOfLabel(source: 'live' | 'cached' | 'unavailable', asOf: string | null): string {
  if (source === 'unavailable' || !asOf || !Number.isFinite(Date.parse(asOf))) return 'Synced totals unavailable'
  return (source === 'cached' ? 'Last confirmed totals • ' : 'Synced totals checked • ') + new Date(asOf).toLocaleString()
}

