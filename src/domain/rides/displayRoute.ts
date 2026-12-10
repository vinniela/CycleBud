import type { LocalRide } from './types'
import { prepareRoute } from './routeSegments'
export function displayRoute(ride:LocalRide){
 if(ride.restoredRoute){const segments=ride.restoredRoute.segments;return {segments,coordinates:segments.flat(),gaps:[],pauses:[],restarts:[],omitted:0}}
 return prepareRoute(ride.points,ride.recordingBreaks)
}
