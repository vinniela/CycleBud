import type { RideSyncState } from './types'

const ALLOWED_SYNC_TRANSITIONS: Record<RideSyncState, readonly RideSyncState[]> = {
  local: ['pending'],
  pending: ['syncing'],
  syncing: ['synced', 'failed'],
  synced: [],
  failed: ['syncing']
}

export function transitionRideSync(from: RideSyncState, to: RideSyncState): RideSyncState {
  if (!ALLOWED_SYNC_TRANSITIONS[from].includes(to)) {
    throw new Error(`Invalid ride sync transition: ${from} → ${to}`)
  }
  return to
}
