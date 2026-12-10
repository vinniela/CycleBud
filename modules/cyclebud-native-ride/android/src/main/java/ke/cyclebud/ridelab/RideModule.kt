package ke.cyclebud.ridelab

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.functions.Queues

class RideModule:Module() {
  private fun context()=appContext.reactContext?:error("Application context unavailable")
  override fun definition()=ModuleDefinition {
    Name("CycleBudNativeRide")
    OnCreate {
      val c=appContext.reactContext
      if(c!=null)RideRuntime.worker.post { try {val db=RideRuntime.store(c);db.event(db.current()?.id,"bridge_created")}catch(_:Exception){} }
    }
    // Module destruction intentionally does not close the service or native worker.
    AsyncFunction("snapshot") { commandId:String? -> RideRuntime.snapshot(context(),commandId) }
    AsyncFunction("command") { commandId:String,rideId:String,action:String ->
      UUID.fromString(commandId);UUID.fromString(rideId);require(action in RidePolicy.actions)
      val c=context()
      // Check lifecycle on the main thread. Window focus is independent of lifecycle.
      if(action in listOf("start","resume","recover")) {
        val activity=appContext.currentActivity
        val resumed=(activity as? LifecycleOwner)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED)==true
        if(activity==null||activity.isFinishing||activity.isDestroyed||!resumed)
          return@AsyncFunction "REJECTED_BEFORE_DISPATCH: Return to Cycle Bud and tap again."
        if(c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED)
          return@AsyncFunction "REJECTED_BEFORE_DISPATCH: Precise location permission required."
      }
      val intent=Intent(c,RideService::class.java).putExtra("commandId",commandId).putExtra("rideId",rideId).putExtra("action",action)
      if(action in listOf("pause","end")) {
        if(RideRuntime.running)c.startService(intent)
        else RideRuntime.worker.post {
          try {val s=RideRuntime.store(c).command(commandId,rideId,action,System.currentTimeMillis());RideRuntime.sessionState=s.state;RideRuntime.outcome(commandId,"APPLIED")}
          catch(e:Exception){RideRuntime.outcome(commandId,"ERROR: "+(e.message?:e.javaClass.simpleName))}
        }
      } else {
        c.startForegroundService(intent)
      }
      commandId
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("projection") { rideId:String,after:Double ->
      UUID.fromString(rideId);require(after>=0&&after.isFinite()&&after%1==0.0)
      RideRuntime.store(context()).projection(rideId,after.toLong()).toString()
    }
    AsyncFunction("discard") { rideId:String -> UUID.fromString(rideId);RideRuntime.store(context()).discard(rideId) }
    AsyncFunction("newId") { UUID.randomUUID().toString() }
    AsyncFunction("points") { rideId:String,after:Double ->
      UUID.fromString(rideId);require(after>=0&&after.isFinite()&&after%1==0.0)
      RideRuntime.store(context()).points(rideId,after.toLong()).toString()
    }
    AsyncFunction("events") { rideId:String,after:Double ->
      UUID.fromString(rideId);require(after>=0&&after.isFinite()&&after%1==0.0)
      RideRuntime.store(context()).events(rideId,after.toLong()).toString()
    }
    AsyncFunction("mark") { rideId:String,name:String ->
      UUID.fromString(rideId);require(name in listOf("camera_test_start","camera_test_end","app_background","app_foreground"))
      RideRuntime.store(context()).event(rideId,"user_marker",name)
    }
    AsyncFunction("evidence") { rideId:String -> UUID.fromString(rideId);RideRuntime.store(context()).evidence(rideId).toString() }
  }
}
