package expo.modules.location.services

import android.content.Context
import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.location.Location
import android.os.SystemClock
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/** Called only from the existing Expo consumer. No second location request. */
object CycleBudReceipt {
  private class DB(context: Context): SQLiteOpenHelper(context, "cyclebud-receipts.db", null, 1) {
    override fun onCreate(db:SQLiteDatabase) {
      db.execSQL("CREATE TABLE owner(slot INTEGER PRIMARY KEY CHECK(slot=1),ride TEXT NOT NULL,epoch INTEGER NOT NULL,open INTEGER NOT NULL)")
      db.execSQL("CREATE TABLE receipt(seq INTEGER PRIMARY KEY AUTOINCREMENT,ride TEXT NOT NULL,epoch INTEGER NOT NULL,received INTEGER NOT NULL,payload TEXT NOT NULL)")
    }
    override fun onUpgrade(db:SQLiteDatabase, old:Int, new:Int) { error("Unknown recording database version") }
  }
  private var helper:DB?=null
  private fun db(c:Context):SQLiteDatabase {
    val h=helper?:DB(c.applicationContext).also{helper=it}
    return h.writableDatabase
  }
  private data class Owner(val ride:String,val epoch:Long,val open:Boolean)
  private fun owner(d:SQLiteDatabase)=d.rawQuery("SELECT ride,epoch,open FROM owner WHERE slot=1",null).use{
    if(it.moveToFirst())Owner(it.getString(0),it.getLong(1),it.getInt(2)==1) else null
  }
  @Volatile var lastFixElapsed:Long=0
    private set
  @Volatile var lastReceiptElapsed:Long=0
    private set
  @Volatile var writeFailed=false
    private set
  @Volatile var serviceRunning=false
  @Volatile var failureCount=0
  @Volatile var lastNativeFixAt=0L
  @Volatile var lastNativeReceiptAt=0L
  @Synchronized fun oldestPendingAt(c:Context):Long? =
    db(c).rawQuery("SELECT received FROM receipt ORDER BY seq LIMIT 1",null).use{if(it.moveToFirst())it.getLong(0) else null}
  @Synchronized fun status(c:Context,id:String,epoch:Long):String {
    val d=db(c);val o=owner(d)
    val count=d.rawQuery("SELECT count(*) FROM receipt WHERE ride=? AND epoch=?",arrayOf(id,epoch.toString())).use{it.moveToFirst();it.getInt(0)}
    val matches=o!=null && o.ride==id && o.epoch==epoch
    return JSONObject().put("owner",if(o==null)"absent" else if(!matches)"other" else if(o.open)"open" else "sealed")
      .put("serviceRunning",serviceRunning).put("receiptBacklog",count).put("writeFailed",writeFailed)
      .put("failureCount",failureCount).put("lastNativeFixAt",if(matches)lastNativeFixAt else 0L)
      .put("lastNativeReceiptAt",if(matches)lastNativeReceiptAt else 0L).toString()
  }
  @Synchronized fun begin(c:Context,id:String,epoch:Long) {
    val d=db(c); val o=owner(d)
    if(o!=null && o.ride==id && o.epoch==epoch && o.open)return
    check(o==null){"Existing native recording must be reconciled"}
    d.execSQL("INSERT INTO owner VALUES(1,?,?,1)", arrayOf(id,epoch))
    lastFixElapsed=0;lastReceiptElapsed=0;lastNativeFixAt=0;lastNativeReceiptAt=0;failureCount=0;writeFailed=false
  }
  @Synchronized fun seal(c:Context,id:String,epoch:Long) {
    val d=db(c);val o=owner(d)?:return
    check(o.ride==id && o.epoch==epoch){"Native recorder ownership differs"}
    d.execSQL("UPDATE owner SET open=0 WHERE slot=1")
  }
  @Synchronized fun finish(c:Context,id:String,epoch:Long) {
    val d=db(c);val o=owner(d)?:return
    check(o.ride==id && o.epoch==epoch && !o.open)
    check(!d.rawQuery("SELECT 1 FROM receipt LIMIT 1",null).use{it.moveToFirst()}){"Native GPS receipts still pending"}
    d.delete("owner","slot=1",null)
  }
  @Synchronized fun capture(c:Context, locations:List<Location>):Boolean {
    if(locations.isEmpty())return true
    val at=System.currentTimeMillis()
    try{
      val d=db(c);val o=owner(d)?:return true
      if(!o.open)return true
      val data=JSONArray()
      for(l in locations){
        val obj=JSONObject().put("latitude",if(l.latitude.isFinite())l.latitude else JSONObject.NULL)
          .put("longitude",if(l.longitude.isFinite())l.longitude else JSONObject.NULL).put("timestamp",l.time)
        if(l.hasAccuracy() && l.accuracy.isFinite())obj.put("accuracyM",l.accuracy.toDouble())
        if(l.hasSpeed() && l.speed.isFinite())obj.put("speedMps",l.speed.toDouble())
        if(l.hasAltitude() && l.altitude.isFinite())obj.put("altitudeM",l.altitude)
        if(android.os.Build.VERSION.SDK_INT>=26 && l.hasVerticalAccuracy() && l.verticalAccuracyMeters.isFinite())obj.put("altitudeAccuracyM",l.verticalAccuracyMeters.toDouble())
        data.put(obj)
      }
      d.insertOrThrow("receipt",null,ContentValues().apply{put("ride",o.ride);put("epoch",o.epoch);put("received",at);put("payload",data.toString())})
      lastNativeFixAt=maxOf(lastNativeFixAt,locations.maxOf{it.time});lastNativeReceiptAt=at
      lastReceiptElapsed=SystemClock.elapsedRealtime()
      locations.filter{it.time>=o.epoch && it.time<=at && it.latitude in -90.0..90.0 && it.longitude in -180.0..180.0}.maxOfOrNull{it.elapsedRealtimeNanos/1000000L}?.let{lastFixElapsed=maxOf(lastFixElapsed,it)}
      writeFailed=false
      Log.i("CycleBudRide","location_callback_received at="+at+" fix="+locations.maxOf{it.time}+" n="+locations.size)
      return true
    }catch(e:Exception){
      failureCount++;writeFailed=true;Log.e("CycleBudRide","native_receipt_failed at="+at+" type="+e.javaClass.simpleName)
      return false
    }
  }
  @Synchronized fun next(c:Context,id:String,epoch:Long):String? {
    return db(c).rawQuery("SELECT seq,received,payload FROM receipt WHERE ride=? AND epoch=? ORDER BY seq LIMIT 1",arrayOf(id,epoch.toString())).use{
      if(!it.moveToFirst()) null else JSONObject().put("seq",it.getLong(0)).put("received",it.getLong(1)).put("points",JSONArray(it.getString(2))).toString()
    }
  }
  @Synchronized fun ack(c:Context,id:String,epoch:Long,seq:Long) {
    db(c).delete("receipt","ride=? AND epoch=? AND seq=?",arrayOf(id,epoch.toString(),seq.toString()))
  }
}
