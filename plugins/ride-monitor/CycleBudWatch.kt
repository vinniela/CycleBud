package expo.modules.location.services

import android.app.KeyguardManager
import android.content.Context
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log

/** Service-owned watchdog, independent of JS; does not start or stop any location request. */
class CycleBudWatch(private val context:Context, private val publish:(String)->Unit) {
  private val handler=Handler(Looper.getMainLooper())
  private val started=SystemClock.elapsedRealtime()
  private var last="";private var locked:Boolean?=null;private var provider:Boolean?=null
  private var lastBacklogSample=-10000L;private var oldest:Long?=null
  private var pressure="";private var delayed=false
  private fun event(name:String){Log.i("CycleBudRide",name+" at="+System.currentTimeMillis())}
  private val tick=object:Runnable {override fun run(){
    try {
      val now=SystemClock.elapsedRealtime()
      val key=(context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isDeviceLocked
      if(key!=locked){if(locked!=null || key)event(if(key)"screen_locked" else "screen_unlocked");locked=key}
      val gps=(context.getSystemService(Context.LOCATION_SERVICE) as LocationManager).isProviderEnabled(LocationManager.GPS_PROVIDER)
      if(gps!=provider){event(if(gps)"location_provider_available" else "location_provider_unavailable");provider=gps}
      if(gps)expo.modules.location.taskConsumers.LocationTaskConsumer.retryKnownMissingRequest()
      val power=(context.getSystemService(Context.POWER_SERVICE) as PowerManager)
      val p="batterySaver="+power.isPowerSaveMode+" thermal="+(if(Build.VERSION.SDK_INT>=29)power.currentThermalStatus else -1)
      if(p!=pressure){event(p);pressure=p}
      val fix=CycleBudReceipt.lastFixElapsed
      val age=(now-(if(fix>0)fix else started)).coerceAtLeast(0)/1000
      val late=age>=__WARN__
      if(late!=delayed){event(if(late)"location_callback_delayed" else "location_callback_recovered");delayed=late}
      if(now-lastBacklogSample>=5000){oldest=CycleBudReceipt.oldestPendingAt(context);lastBacklogSample=now}
      val handoffLate=oldest?.let{System.currentTimeMillis()-it>=__INTERRUPT__*1000L}?:false
      val text=when {
        CycleBudReceipt.writeFailed -> "GPS storage failed. Open Cycle Bud when stopped."
        !gps -> "GPS provider unavailable. Route continuity uncertain."
        age>=__INTERRUPT__ -> "No fresh GPS fix for __INTERRUPT__ seconds or more."
        age>=__DEGRADE__ -> "GPS delivery degraded. Check the route when stopped."
        handoffLate -> "GPS stored on phone; ride processing delayed."
        late -> "GPS update late."
        fix<=0 -> "Waiting for the first GPS fix."
        else -> "Recent GPS received in local storage."
      }
      if(text!=last){publish(text);last=text}
    }catch(e:Exception){event("watch_error "+e.javaClass.simpleName);if(last!="Health unavailable")try{publish("GPS health unavailable.");last="Health unavailable"}catch(_:Exception){}}
    handler.postDelayed(this,1000)
  }}
  fun start(){handler.post(tick)}
  fun close(){handler.removeCallbacks(tick)}
}
