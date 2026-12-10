const fs=require('fs'),path=require('path'),crypto=require('crypto')
const {withDangerousMod}=require('expo/config-plugins')
const digest=t=>crypto.createHash('sha256').update(t.replace(/\r\n/g,'\n')).digest('hex')
const base='android/src/main/java/expo/modules/location'
function patch(dir) {
  const defs=[
    ['taskConsumers/LocationTaskConsumer.kt','4ed55ae2a285ffc3add788266ad997808754d82b09559d0d03237ffdc218acb4',[
      ['private var mTask: TaskInterface?', 'private var requestState="absent"\n  private var requestGeneration=0\n  private var nextRetry=0L\n  private var mTask: TaskInterface?'],
      ['context.startForegroundService(serviceIntent)','nextRetry=android.os.SystemClock.elapsedRealtime()+20000L\n      context.startForegroundService(serviceIntent)'],
      ['mPendingIntent = preparePendingIntent()', 'mPendingIntent = mPendingIntent ?: preparePendingIntent()'],
      ['it.cancel()', 'it.cancel()\n      mPendingIntent=null'],
      ['mTask = task\n    startLocationUpdates()', 'mTask = task\n    if(task.name=="cyclebud-ride-location-v1") activeConsumer=java.lang.ref.WeakReference(this)\n    startLocationUpdates()'],
      ['Log.w(TAG, "There is no location provider available")','requestState="absent"\n      Log.w(TAG, "There is no location provider available")'],
      ['mLocationClient.requestLocationUpdates(locationRequest, intent)','requestState="pending"\n      val generation=++requestGeneration\n      mLocationClient.requestLocationUpdates(locationRequest, intent).addOnSuccessListener { if(generation==requestGeneration){requestState="registered";Log.i("CycleBudRide","request_registered at="+System.currentTimeMillis())} }.addOnFailureListener { if(generation==requestGeneration){requestState="failed"; Log.w("CycleBudRide","request_failed at="+System.currentTimeMillis()+" type="+it.javaClass.simpleName)} }'],
      ['Log.w(TAG, "Location request has been rejected."', 'requestState="failed"\n      Log.w(TAG, "Location request has been rejected."'],
      ['private fun stopLocationUpdates() {','private fun stopLocationUpdates() {\n    requestGeneration++; requestState="absent"'],
      ['private const val TAG = "LocationTaskConsumer"', 'private var activeConsumer:java.lang.ref.WeakReference<LocationTaskConsumer>?=null\n    fun retryKnownMissingRequest(){\n      val c=activeConsumer?.get()?:return\n      if(c.mTask?.name!="cyclebud-ride-location-v1" || c.requestState !in listOf("absent","failed"))return\n      val ctx=c.context?:return\n      if(ctx.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)!=android.content.pm.PackageManager.PERMISSION_GRANTED)return\n      if(android.os.Build.VERSION.SDK_INT>=29 && !AppForegroundedSingleton.isForegrounded && ctx.checkSelfPermission(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION)!=android.content.pm.PackageManager.PERMISSION_GRANTED)return\n      val now=android.os.SystemClock.elapsedRealtime();if(now<c.nextRetry)return\n      c.nextRetry=now+20000L;Log.i("CycleBudRide","recovery_attempt request_"+c.requestState+" at="+System.currentTimeMillis());c.startLocationUpdates()\n    }\n    private const val TAG = "LocationTaskConsumer"'],
      ['override fun onHostResume() {', 'override fun onHostResume() {\n    if (mTask?.name=="cyclebud-ride-location-v1" && mService==null && !expo.modules.location.services.CycleBudReceipt.serviceRunning && AppForegroundedSingleton.isForegrounded && android.os.SystemClock.elapsedRealtime()>=nextRetry) {\n      nextRetry=android.os.SystemClock.elapsedRealtime()+20000L\n      try { maybeStartForegroundService() } catch(e:Exception){Log.w("CycleBudRide","recovery_failed type="+e.javaClass.simpleName)}\n    }'],
      ['private fun handleLocationUpdate(locations: List<Location>) {\n    if (locations.isEmpty()) return','private fun handleLocationUpdate(locations: List<Location>) {\n    if (locations.isEmpty()) return\n    if (mTask?.name == "cyclebud-ride-location-v1") context?.let { ctx -> if(!expo.modules.location.services.CycleBudReceipt.capture(ctx.applicationContext, locations)) for(l in locations) l.extras=Bundle(l.extras ?: Bundle()).apply { putBoolean("cycleBudUnspooled",true) } }'],['data.add(bundle)','if(location.extras?.getBoolean("cycleBudUnspooled")==true)bundle.putBoolean("cycleBudUnspooled",true)\n        data.add(bundle)']]],
    ['LocationModule.kt','74404105155747a6eeedee253f4f42d252d2160598870de84e8a259043737846',[
      ['Name("ExpoLocation")','Name("ExpoLocation")\n'+['begin','seal','finish','status','next','ack'].map(method=>
        '    AsyncFunction("cycleBud'+method+'") { id:String, epoch:Double'+(method==='ack'?', seq:Double':'')+' -> expo.modules.location.services.CycleBudReceipt.'+method+'(mContext,id,epoch.toLong()'+(method==='ack'?',seq.toLong()':'')+') }').join('\n')]]],
    ['services/LocationTaskService.kt','7954e7e7be7b9780fe852f99b996291c37ffa07163834cf75dc81b9c51c36a4a',[
      ['return START_REDELIVER_INTENT','CycleBudReceipt.serviceRunning=true\n    android.util.Log.i("CycleBudRide","location_service_started at="+System.currentTimeMillis())\n    return START_REDELIVER_INTENT'],
      ['fun stop() {','override fun onDestroy() {\n    monitor?.close(); monitor=null; CycleBudReceipt.serviceRunning=false\n    android.util.Log.i("CycleBudRide","location_service_stopped at="+System.currentTimeMillis())\n    super.onDestroy()\n  }\n  private var monitor:CycleBudWatch?=null\n  fun stop() {\n    monitor?.close();monitor=null'],
      ['startForeground(mServiceId, notification)','startForeground(mServiceId, notification)\n    monitor?.close();monitor=null\n    if(serviceOptions.getString("notificationTitle")=="Cycle Bud ride session") {\n      monitor=CycleBudWatch(this){body ->\n        val next=Bundle(serviceOptions); next.putString("notificationBody",body)\n        (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(mServiceId,buildServiceNotification(next))\n      }.also{it.start()}\n    }']]]]
  const limits=require('../../src/domain/rides/healthThresholds.json')
  if(![limits.warn,limits.degrade,limits.interrupt].every(Number.isSafeInteger)||!(0<limits.warn&&limits.warn<limits.degrade&&limits.degrade<limits.interrupt))throw Error('Invalid GPS warning thresholds')
  const changes=[]
  for(const [file,expected,edits] of defs) {
    const dest=path.join(dir,base,file), current=fs.readFileSync(dest,'utf8').replace(/\r\n/g,'\n')
    let original=current
    for(const [a,b] of [...edits].reverse())if(original.includes(b))original=original.split(b).join(a)
    if(digest(original)!==expected)throw Error('Unrecognized Expo source: '+file)
    let out=original;for(const [a,b] of edits){if(!out.includes(a))throw Error('Missing Expo hook: '+file);out=out.split(a).join(b)}
    changes.push([dest,out])
  }
  for(const file of ['CycleBudReceipt.kt','CycleBudWatch.kt'])changes.push([path.join(dir,base,'services',file),fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('__WARN__',String(limits.warn)).replaceAll('__DEGRADE__',String(limits.degrade)).replaceAll('__INTERRUPT__',String(limits.interrupt))])
  for(const [f,t] of changes)fs.writeFileSync(f,t)
}
module.exports=config=>withDangerousMod(config,['android',async mod=>{
  patch(path.dirname(require.resolve('expo-location/package.json',{paths:[mod.modRequest.projectRoot]})));return mod
}])
module.exports.patch=patch
