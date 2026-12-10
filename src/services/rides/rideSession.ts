import { calculateRideMetrics } from '../../domain/rides/metrics'
import type { LocalRide, RidePoint } from '../../domain/rides/types'
import {
  appendRidePointInMemory,
  beginRideEnding,
  moveRideToReview,
  pauseRide,
  resumeRide,
  returnRideToActive,
  saveRideLocally,
  startRide
} from './rideController'
import { saveLocalRide } from './localRideStore'
import { syncRide } from './rideSync'

const CHECKPOINT_INTERVAL_MS = 10_000
const CHECKPOINT_POINT_INTERVAL = 5

export type RideSessionListener = (ride: LocalRide) => void

/**
 * Owns the active in-memory ride. GPS/background services feed points into this controller.
 * Durable checkpoints are periodic plus forced at every lifecycle boundary.
 */
export class RideSessionController {
  private ride: LocalRide
  private pointsSinceCheckpoint = 0
  private lastCheckpointMs: number
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(initialRide: LocalRide, private readonly listener?: RideSessionListener) {
    this.ride = initialRide
    this.lastCheckpointMs = Date.parse(initialRide.lastCheckpointAt) || Date.now()
  }

  get snapshot(): LocalRide {
    return this.ride
  }

  private publish() {
    this.listener?.(this.ride)
  }

  private queueCheckpoint(force = false): Promise<void> {
    const now = Date.now()
    const dueByTime = now - this.lastCheckpointMs >= CHECKPOINT_INTERVAL_MS
    const dueByPoints = this.pointsSinceCheckpoint >= CHECKPOINT_POINT_INTERVAL
    if (!force && !dueByTime && !dueByPoints) return this.writeQueue

    const snapshot = { ...this.ride, metrics: calculateRideMetrics(this.ride) }
    this.ride = snapshot
    this.pointsSinceCheckpoint = 0
    this.lastCheckpointMs = now
    this.publish()

    this.writeQueue = this.writeQueue.catch(() => undefined).then(async () => {
      const saved = await saveLocalRide(snapshot)
      // Do not overwrite newer in-memory points with an older asynchronous checkpoint.
      if (this.ride === snapshot) {
        this.ride = saved
        this.publish()
      }
    })
    return this.writeQueue
  }

  async start() {
    this.ride = await startRide(this.ride)
    this.lastCheckpointMs = Date.now()
    this.publish()
    return this.ride
  }

  ingestPoint(point: RidePoint) {
    const beforeCount = this.ride.points.length
    this.ride = appendRidePointInMemory(this.ride, point)
    if (this.ride.points.length !== beforeCount) this.pointsSinceCheckpoint += 1
    this.publish()
    void this.queueCheckpoint(false).catch(error => {
      console.error('Ride checkpoint failed', error)
    })
    return this.ride
  }

  async pause() {
    await this.queueCheckpoint(true)
    this.ride = await pauseRide(this.ride)
    this.publish()
    return this.ride
  }

  async resume() {
    this.ride = await resumeRide(this.ride)
    this.publish()
    return this.ride
  }

  async beginEnding() {
    await this.queueCheckpoint(true)
    this.ride = await beginRideEnding(this.ride)
    this.publish()
    return this.ride
  }

  async moveToReview() {
    this.ride = await moveRideToReview(this.ride)
    this.publish()
    return this.ride
  }

  async returnToActive() {
    this.ride = await returnRideToActive(this.ride)
    this.publish()
    return this.ride
  }

  async save() {
    await this.queueCheckpoint(true)
    this.ride = await saveRideLocally(this.ride)
    this.publish()
    return this.ride
  }


  async sync() {
    await this.flush()
    this.ride = await syncRide(this.ride)
    this.publish()
    return this.ride
  }

  async flush() {
    await this.queueCheckpoint(true)
    await this.writeQueue
    return this.ride
  }
}
