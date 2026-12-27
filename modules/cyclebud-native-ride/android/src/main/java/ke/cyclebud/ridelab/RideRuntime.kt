package ke.cyclebud.ridelab

import android.content.Context
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/** Process-owned resources: no React screen, JS listener or module owns this worker. */
object RideRuntime {
  private val thread=HandlerThread("CycleBudNativeRecorder").apply{start()}
  val worker=Handler(thread.looper)
  @Volatile var sessionState:String?=null
  @Volatile var workerHeartbeat=SystemClock.elapsedRealtime()
  @Volatile var running=false
  @Volatile var registered=false
  @Volatile var requestRegisteredElapsed=0L
  @Volatile var providerAvailable=true
  @Volatile var storageFailed=false
  @Volatile var lastCallbackAt=0L
  @Volatile var lastCallbackElapsed=0L
  @Volatile var lastFixAt=0L
  @Volatile var lastFixElapsed=0L
  @Volatile var lastCommitObservedAt=0L
  @Volatile var startedElapsed=SystemClock.elapsedRealtime()
  @Volatile var lastError=""
  @Volatile var pendingBatches=0
  @Volatile var lostBatches=0
  val outcomes=ConcurrentHashMap<String,String>()
  private var db:RideStore?=null
  @Synchronized fun store(context:Context):RideStore = db?:RideStore(context.applicationContext).also{db=it}
  fun snapshot(context:Context,commandId:String?):String {
    val db=store(context);val result=db.snapshot();val state=result.optJSONObject("session")?.optString("state")
    val age=(SystemClock.elapsedRealtime()-(if(lastFixElapsed>0)lastFixElapsed else startedElapsed)).coerceAtLeast(0)
    return result.put("health",RidePolicy.health(state,running,registered,providerAvailable,storageFailed,age,lastFixElapsed>0))
      .put("serviceRunning",running).put("requestRegistered",registered).put("providerAvailable",providerAvailable)
      .put("lastNativeCallbackAt",lastCallbackAt).put("lastNativeFixAt",lastFixAt).put("lastCommitObservedAt",lastCommitObservedAt)
      .put("freshFixAgeMs",age).put("storageFailed",storageFailed).put("pendingBatches",pendingBatches).put("lostBatches",lostBatches)
      .put("lastError",lastError).put("commandCommitted",commandId?.let{db.committed(it)}?:false)
      .put("commandOutcome",commandId?.let{outcomes[it]}?:JSONObject.NULL).toString()
  }
  fun outcome(id:String,value:String){if(outcomes.size>128)outcomes.clear();outcomes[id]=value}
}
