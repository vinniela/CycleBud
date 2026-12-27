package ke.cyclebud.ridelab

/** Pure policy. Acquisition and SQL are deliberately outside this class. */
object RidePolicy {
  val actions = setOf("start", "pause", "resume", "end", "recover")

  fun shouldRecoverSubscription(state:String?, running:Boolean, registered:Boolean,
    providerAvailable:Boolean, storageFailed:Boolean, backlogEmpty:Boolean, permissionGranted:Boolean,
    foreground:Boolean, callbackAgeMs:Long, staleAfterMs:Long, cooldownReady:Boolean):Boolean =
    state=="ACTIVE" && running && registered && providerAvailable && !storageFailed && backlogEmpty &&
      permissionGranted && foreground && callbackAgeMs>=staleAfterMs && cooldownReady
  fun transition(state: String?, action: String): String = when (action) {
    "start" -> { check(state == null) { "A session already exists; recover or finish it." }; "ACTIVE" }
    "pause" -> { check(state in listOf("ACTIVE", "PAUSED")); "PAUSED" }
    "resume" -> { check(state in listOf("PAUSED", "ACTIVE")); "ACTIVE" }
    "end" -> { check(state != null); "ENDED" }
    "recover" -> { check(state in listOf("ACTIVE", "PAUSED")); state!! }
    else -> error("Unknown command")
  }
  fun rejection(state: String, interval: Long, expectedInterval: Long, fix: Long,
    start: Long, last: Long, received: Long, latitude: Double, longitude: Double, accuracy:Double?=null): String? = when {
    state != "ACTIVE" -> "not_recording"
    interval != expectedInterval -> "old_interval"
    !latitude.isFinite() || !longitude.isFinite() || latitude !in -90.0..90.0 || longitude !in -180.0..180.0 || fix <= 0 -> "invalid"
    accuracy!=null&&(!accuracy.isFinite()||accuracy<0) -> "invalid"
    fix < start -> "before_interval"
    fix > received + 2000 -> "future_timestamp"
    fix <= last -> "duplicate_or_older"
    else -> null
  }
  fun health(state: String?, running: Boolean, registered: Boolean, provider: Boolean,
    storageFailed: Boolean, ageMs: Long, hasFix: Boolean): String = when {
    state == null || state == "ENDED" -> "STOPPED"
    storageFailed -> "PERSISTENCE_FAILED"
    state == "PAUSED" -> "PAUSED"
    !running -> "INTERRUPTED"
    !provider -> "GPS_UNAVAILABLE"
    !registered -> "SERVICE_DEGRADED"
    ageMs >= 20000 -> "INTERRUPTED"
    ageMs >= 10000 -> "GPS_DELIVERY_DEGRADED"
    ageMs >= 5000 -> "GPS_UPDATE_LATE"
    !hasFix -> "INITIALISING"
    else -> "RECORDING_HEALTHY"
  }
}
