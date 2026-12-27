package ke.cyclebud.ridelab

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationManager
import android.os.*
import android.util.Log
import com.google.android.gms.location.*
import com.google.android.gms.tasks.Tasks
import java.util.concurrent.TimeUnit

class RideService:Service() {
  private val channel="cyclebud-native-recording"
  private val notificationId=19421
  private val main=Handler(Looper.getMainLooper())
  private lateinit var client:FusedLocationProviderClient
  private lateinit var store:RideStore
  // Accessed only on the serial native worker.
  private var callback:LocationCallback?=null
  private var requestRide:String?=null
  private var requestInterval=0L
  private var generation=0L
  private data class Batch(val ride:String,val interval:Long,val locations:List<Location>,val received:Long)
  private val backlog=ArrayDeque<Batch>()
  private var lastHealth=""
  private var nextSubscriptionRecovery=0L
  private var recoveryInProgress=false
  private val callbackStaleAfterMs=20000L
  private val recoveryCooldownMs=60000L
  private var availability="unknown"
  private var foreground=false
  private fun watchSubscription(session:RideStore.Session,enabled:Boolean){
    if(session.state!="ACTIVE" || !RideRuntime.running || !enabled)return
    val now=SystemClock.elapsedRealtime()
    val callbackAge=if(RideRuntime.lastCallbackElapsed>0L) now-RideRuntime.lastCallbackElapsed
      else if(RideRuntime.requestRegisteredElapsed>0L) now-RideRuntime.requestRegisteredElapsed else 0L
    val permission=checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED
    val eligible=RidePolicy.shouldRecoverSubscription(session.state,RideRuntime.running,RideRuntime.registered,
      availability=="true",RideRuntime.storageFailed,backlog.isEmpty(),permission,foreground,
      callbackAge,callbackStaleAfterMs,now>=nextSubscriptionRecovery && !recoveryInProgress)
    if(!eligible)return
    recoveryInProgress=true;nextSubscriptionRecovery=now+recoveryCooldownMs
    try{
      store.event(session.id,"subscription_recovery_requested","callbackAgeMs=$callbackAge cooldownMs=$recoveryCooldownMs")
      detach()
      store.event(session.id,"subscription_recovery_removed")
      attach(session)
      store.event(session.id,"subscription_recovery_registered")
    }catch(e:Exception){
      try{store.event(session.id,"subscription_recovery_failed",e.javaClass.simpleName)}catch(_:Exception){}
      fail(e)
    }finally{recoveryInProgress=false}
  }
  private var lastLocked:Boolean?=null
  @Volatile private var healthQueued=false
  override fun onBind(intent:Intent?) = null
  private fun notification(text:String):Notification {
    val launch=packageManager.getLaunchIntentForPackage(packageName)
    val pending=launch?.let{PendingIntent.getActivity(this,0,it,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)}
    return Notification.Builder(this,channel).setContentTitle("Cycle Bud ride recording")
      .setContentText(text).setSmallIcon(android.R.drawable.ic_menu_mylocation).setOngoing(true)
      .setOnlyAlertOnce(true).setContentIntent(pending).build()
  }
  override fun onCreate() {
    super.onCreate();client=LocationServices.getFusedLocationProviderClient(this);store=RideRuntime.store(this)
    getSystemService(NotificationManager::class.java)?.createNotificationChannel(NotificationChannel(channel,"Cycle Bud recording",NotificationManager.IMPORTANCE_LOW))
    RideRuntime.startedElapsed=SystemClock.elapsedRealtime();RideRuntime.running=true
    RideRuntime.worker.post{try{store.event(store.current()?.id,"service_created")}catch(e:Exception){fail(e)}}
    main.post(healthTick)
  }
  override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int {
    try {
      if(intent?.getStringExtra("action") !in listOf("pause","end") || !foreground) {
      if(Build.VERSION.SDK_INT>=29)startForeground(notificationId,notification("Checking native recording state…"),ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
      else startForeground(notificationId,notification("Checking native recording state…"))
      foreground=true
      }
    }catch(e:Exception){fail(e);intent?.getStringExtra("commandId")?.let{RideRuntime.outcome(it,"ERROR: "+e.javaClass.simpleName)};stopSelf();return START_NOT_STICKY}
    val id=intent?.getStringExtra("commandId");val ride=intent?.getStringExtra("rideId");val action=intent?.getStringExtra("action")
    RideRuntime.worker.post {
      try {
        val session=if(id!=null&&ride!=null&&action!=null) {
          // Attempt to commit previously received batches before closing a recording interval.
          if(action in listOf("pause","end")){flush();check(backlog.isEmpty()){ "Uncommitted GPS batches retained. Retry after storage recovery." }}
          store.command(id,ride,action,System.currentTimeMillis())
        } else store.current()?.also{store.event(it.id,"service_recreated","Same ride; no fabricated pause/resume")}
        RideRuntime.sessionState=session?.state
        if(session==null||session.state!="ACTIVE") {
          detach()
          if(session==null||session.state=="ENDED"){main.post{stopForeground(STOP_FOREGROUND_REMOVE);stopSelfResult(startId)}}
        } else {
          // Explicit recovery preserves a healthy existing request. Never blind-restart it.
          attach(session)
        }
        RideRuntime.lastError=""
        if(id!=null)RideRuntime.outcome(id,"APPLIED")
      }catch(e:Exception){fail(e);if(id!=null)RideRuntime.outcome(id,"ERROR: "+(e.message?:e.javaClass.simpleName))}
    }
    // Android may recreate the service. Force-stop and reboot are not promised to restart it.
    return START_STICKY
  }
  private fun fail(e:Exception){
    RideRuntime.lastError=e.message?:e.javaClass.simpleName
    Log.e("CycleBudNativeLab","engine_error type="+e.javaClass.simpleName)
    try{store.event(store.current()?.id,"engine_error",e.javaClass.simpleName)}catch(_:Exception){RideRuntime.storageFailed=true}
  }
  private fun attach(s:RideStore.Session){
    if(callback!=null&&requestRide==s.id&&requestInterval==s.interval&&RideRuntime.registered)return
    check(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED){"Precise location permission required"}
    detach() // No replacement request until old removal is confirmed.
    val ticket=++generation
    val cb=object:LocationCallback(){
      override fun onLocationAvailability(value:LocationAvailability){if(ticket==generation){availability=value.isLocationAvailable.toString();RideRuntime.providerAvailable=value.isLocationAvailable;try{store.event(s.id,"provider_availability",value.isLocationAvailable.toString())}catch(e:Exception){fail(e)}}}
      override fun onLocationResult(result:LocationResult){
        val at=System.currentTimeMillis()
        val callbackElapsed=SystemClock.elapsedRealtime()
        val firstCallback=RideRuntime.lastCallbackElapsed==0L || RideRuntime.lastCallbackElapsed<RideRuntime.requestRegisteredElapsed
        RideRuntime.lastCallbackAt=at;RideRuntime.lastCallbackElapsed=callbackElapsed
        if(firstCallback)try{store.event(s.id,"subscription_callback_resumed")}catch(e:Exception){fail(e)}
        if(ticket!=generation){try{store.event(s.id,"late_callback_discarded","Obsolete request generation")}catch(e:Exception){fail(e)};return}
        if(backlog.size>=32){RideRuntime.lostBatches++;RideRuntime.storageFailed=true;try{store.event(s.id,"buffer_overflow","One delivered batch could not be retained")}catch(e:Exception){fail(e)};return}
        backlog.add(Batch(s.id,s.interval,result.locations.map{Location(it)},at));RideRuntime.pendingBatches=backlog.size
        flush()
      }
    }
    callback=cb;requestRide=s.id;requestInterval=s.interval
    val request=LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY,3000L).setMinUpdateIntervalMillis(1000L)
      .setMinUpdateDistanceMeters(0f).setMaxUpdateDelayMillis(0L).build()
    try {
      Tasks.await(client.requestLocationUpdates(request,cb,RideRuntime.worker.looper),10,TimeUnit.SECONDS)
      RideRuntime.registered=true
      RideRuntime.requestRegisteredElapsed=SystemClock.elapsedRealtime()
      RideRuntime.lastCallbackElapsed=0L;RideRuntime.lastCallbackAt=0L
      availability="unknown";RideRuntime.providerAvailable=false
      store.event(s.id,"request_registered","interval="+s.interval+" lastAcceptedFixPreserved="+(RideRuntime.lastFixElapsed>0))
    }catch(e:Exception){RideRuntime.registered=false;throw e} // Retain callback so retry removes an uncertain request first.
  }
  private fun detach(){
    val cb=callback?:return
    Tasks.await(client.removeLocationUpdates(cb),10,TimeUnit.SECONDS)
    generation++;callback=null;requestRide=null;RideRuntime.registered=false;RideRuntime.requestRegisteredElapsed=0L
    store.event(store.latest()?.id,"request_removed")
  }
  private fun flush(){
    while(backlog.isNotEmpty()) {
      val batch=backlog.first()
      try {
        val accepted=store.capture(batch.ride,batch.interval,batch.locations,batch.received)
        RideRuntime.lastCommitObservedAt=System.currentTimeMillis()
        if(accepted>0){
          val committedFix=store.latest()?.lastFix
          val fresh=batch.locations.find{it.time==committedFix}
          if(fresh!=null){RideRuntime.lastFixAt=fresh.time;RideRuntime.lastFixElapsed=fresh.elapsedRealtimeNanos/1000000L}
        }
        backlog.removeFirst();RideRuntime.pendingBatches=backlog.size;RideRuntime.storageFailed=false
      }catch(e:Exception){RideRuntime.storageFailed=true;fail(e);return}
    }
  }
  private val healthTick=object:Runnable { override fun run(){
    if(!RideRuntime.running)return
    // Independent warning when native persistence/command worker itself stops advancing.
    if(SystemClock.elapsedRealtime()-RideRuntime.workerHeartbeat>15000) {
      getSystemService(NotificationManager::class.java)?.notify(notificationId,notification("Native processing delayed — recording health uncertain"))
    }
    if(!healthQueued){healthQueued=true;RideRuntime.worker.post {
      RideRuntime.workerHeartbeat=SystemClock.elapsedRealtime()
      try {
        flush()
        val locked=getSystemService(KeyguardManager::class.java)?.isDeviceLocked
        if(locked!=lastLocked){store.event(store.latest()?.id,if(locked==true)"screen_locked" else "screen_unlocked");lastLocked=locked}
        val enabled=(getSystemService(LocationManager::class.java)?.isLocationEnabled == true)
        if(!enabled)RideRuntime.providerAvailable=false
        store.current()?.let{watchSubscription(it,enabled)}
        val json=org.json.JSONObject(RideRuntime.snapshot(this@RideService,null))
        val health=if(!enabled&&json.optJSONObject("session")?.optString("state")=="ACTIVE")"GPS_UNAVAILABLE" else json.getString("health")
        if(health!=lastHealth){store.event(store.latest()?.id,"health",health);lastHealth=health}
        val body=when(health){"RECORDING_HEALTHY"->"Fresh GPS committed on this phone";"PAUSED"->"Paused — GPS recording stopped";else->health.replace('_',' ')+" — open Cycle Bud when stopped"}
        main.post{if(RideRuntime.running)getSystemService(NotificationManager::class.java)?.notify(notificationId,notification(body))}
      }catch(e:Exception){fail(e);main.post{if(RideRuntime.running)getSystemService(NotificationManager::class.java)?.notify(notificationId,notification("Recording health unavailable"))}}
      finally {healthQueued=false}
    }}
    main.postDelayed(this,5000)
  }}
  override fun onDestroy(){
    RideRuntime.running=false;RideRuntime.registered=false;RideRuntime.requestRegisteredElapsed=0L;main.removeCallbacks(healthTick)
    RideRuntime.worker.post{try{detach();store.event(store.latest()?.id,"service_destroyed")}catch(e:Exception){fail(e)}}
    super.onDestroy()
  }
}
