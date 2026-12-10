/** Usage is available only when both readings are reliable and comparable.
 * Retrospective installation and late-synced journeys need a separate calculation;
 * do not use lifetime bicycle mileage as a component baseline. */
export function componentUsageKm(input: {
  installedAtBikeKm: number | null
  currentBikeKm: number | null
  readingsComparable: boolean
}): number | null {
  const { installedAtBikeKm: start, currentBikeKm: end, readingsComparable } = input
  if (!readingsComparable || start === null || end === null ||
      !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return null
  return end - start
}

import type { LocalRide } from '../rides/types'
// This deliberately measures only verified ride records available on this phone.
// Tracking starts when the installation record was created, not a guessed odometer.
export function trackedComponentKm(rides:readonly LocalRide[]|null, owner:string, bike:string, trackedAt?:string, removedAt?:string|null):number|null{
  const start=Date.parse(trackedAt??''),end=removedAt?Date.parse(removedAt):Infinity
  if(!rides||!Number.isFinite(start)||isNaN(end)||end<start)return null
  const ids=new Set<string>();let total=0
  for(const ride of rides){
    if(ride.userId!==owner||ride.bikeId!==bike||ride.lifecycle!=='saved'||ride.syncState!=='synced'||ids.has(ride.id))continue
    const a=Date.parse(ride.startedAt??''),b=Date.parse(ride.endedAt??'')
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||a<start||b>end)continue
    if(!Number.isFinite(ride.metrics.distanceKm)||ride.metrics.distanceKm<0)return null
    ids.add(ride.id);total+=ride.metrics.distanceKm
  }
  return total
}
