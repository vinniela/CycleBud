import type { RideLifecycleState } from './types'

const ALLOWED_TRANSITIONS: Record<RideLifecycleState, readonly RideLifecycleState[]> = {
  ready: ['active'],
  active: ['paused', 'ending'],
  paused: ['active', 'ending'],
  ending: ['review'],
  review: ['saved', 'active'],
  saved: []
}

export function canTransitionRide(
  from: RideLifecycleState,
  to: RideLifecycleState
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

export function transitionRide(
  from: RideLifecycleState,
  to: RideLifecycleState
): RideLifecycleState {
  if (!canTransitionRide(from, to)) {
    throw new Error(`Invalid ride transition: ${from} → ${to}`)
  }
  return to
}
