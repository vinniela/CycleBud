package ke.cyclebud.ridelab

import android.content.Context
import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.location.Location
import org.json.JSONArray
import org.json.JSONObject

/** Native recording journal; the existing ride store is a derived application projection. */
class RideStore(context: Context): SQLiteOpenHelper(context, "cyclebud-native-engine-v1.db", null, 1) {
  init { setWriteAheadLoggingEnabled(true) }
  override fun onConfigure(db: SQLiteDatabase) { db.setForeignKeyConstraintsEnabled(true) }
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE sessions(id TEXT PRIMARY KEY,state TEXT NOT NULL,started INTEGER NOT NULL,ended INTEGER,interval INTEGER NOT NULL,accept_after INTEGER NOT NULL,seq INTEGER NOT NULL DEFAULT 0,last_fix INTEGER NOT NULL DEFAULT 0,last_write INTEGER NOT NULL DEFAULT 0)")
    db.execSQL("CREATE UNIQUE INDEX one_unfinished ON sessions((1)) WHERE state <> 'ENDED'")
    db.execSQL("CREATE TABLE observations(receipt INTEGER PRIMARY KEY AUTOINCREMENT,ride TEXT NOT NULL REFERENCES sessions(id),interval INTEGER NOT NULL,fix INTEGER NOT NULL,received INTEGER NOT NULL,written INTEGER NOT NULL,seq INTEGER,reason TEXT,payload TEXT,UNIQUE(ride,seq))")
    db.execSQL("CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT,ride TEXT,at INTEGER NOT NULL,kind TEXT NOT NULL,detail TEXT NOT NULL)")
    db.execSQL("CREATE TABLE commands(id TEXT PRIMARY KEY,ride TEXT NOT NULL,action TEXT NOT NULL,at INTEGER NOT NULL)")
  }
  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) { error("Migration required; do not delete this database") }
  data class Session(val id:String,val state:String,val started:Long,val interval:Long,val acceptAfter:Long,val seq:Long,val lastFix:Long,val lastWrite:Long)
  private fun session(db:SQLiteDatabase, id:String?):Session? {
    val where=if(id==null)"state <> 'ENDED'" else "id=?"
    return db.rawQuery("SELECT id,state,started,interval,accept_after,seq,last_fix,last_write FROM sessions WHERE $where LIMIT 1",if(id==null)null else arrayOf(id)).use {
      if(!it.moveToFirst())null else Session(it.getString(0),it.getString(1),it.getLong(2),it.getLong(3),it.getLong(4),it.getLong(5),it.getLong(6),it.getLong(7))
    }
  }
  fun current():Session?=session(readableDatabase,null)
  fun latest():Session?= current() ?: readableDatabase.rawQuery("SELECT id FROM sessions ORDER BY started DESC LIMIT 1",null).use {if(it.moveToFirst())session(readableDatabase,it.getString(0)) else null}
  private fun event(db:SQLiteDatabase,ride:String?,kind:String,detail:String,at:Long) {
    db.insertOrThrow("events",null,ContentValues().apply{put("ride",ride);put("at",at);put("kind",kind);put("detail",detail)})
  }
  fun event(ride:String?,kind:String,detail:String="")=event(writableDatabase,ride,kind,detail,System.currentTimeMillis())
  fun command(id:String,ride:String,action:String,at:Long):Session {
    val db=writableDatabase;db.beginTransaction()
    try {
      val previous=db.rawQuery("SELECT ride,action FROM commands WHERE id=?",arrayOf(id)).use {
        if(it.moveToFirst()){check(it.getString(0)==ride&&it.getString(1)==action){"Command ID reused with different contents"};true}else false
      }
      if(!previous){
        val active=session(db,null);val old=session(db,ride)
        check(active==null||active.id==ride){"Another ride owns recording"}
        val next=RidePolicy.transition(old?.state,action)
        if(old==null){db.execSQL("INSERT INTO sessions(id,state,started,interval,accept_after) VALUES(?,?,?,1,?)",arrayOf<Any?>(ride,next,at,at))}
        else if(next!=old.state){
          val resume=action=="resume"
          db.execSQL("UPDATE sessions SET state=?,ended=?,interval=?,accept_after=? WHERE id=?",arrayOf<Any?>(next,if(next=="ENDED")at else null,old.interval+if(resume)1 else 0,if(resume)at else old.acceptAfter,ride))
        }
        db.execSQL("INSERT INTO commands VALUES(?,?,?,?)",arrayOf<Any?>(id,ride,action,at))
        event(db,ride,"command_"+action,id,at)
      }
      val result=session(db,ride)!!;db.setTransactionSuccessful();return result
    }finally{db.endTransaction()}
  }
  fun committed(id:String):Boolean=readableDatabase.rawQuery("SELECT 1 FROM commands WHERE id=?",arrayOf(id)).use{it.moveToFirst()}
  /** Accepted means committed, never merely placed in a JS or in-memory queue. */
  fun capture(ride:String,interval:Long,locations:List<Location>,received:Long):Int {
    val db=writableDatabase;db.beginTransaction()
    try {
      val s=session(db,ride)?:error("Unknown session");var last=s.lastFix;var seq=s.seq;var accepted=0
      for(l in locations.sortedBy{it.time}) {
        val reason=RidePolicy.rejection(s.state,interval,s.interval,l.time,s.acceptAfter,last,received,l.latitude,l.longitude,if(l.hasAccuracy())l.accuracy.toDouble() else null)
        // Do not retain paused/ended coordinates. Other rejected observations preserve original evidence.
        val payload=if(reason=="not_recording"||reason=="old_interval")null else JSONObject().apply {
          put("latitude",if(l.latitude.isFinite())l.latitude else JSONObject.NULL);put("longitude",if(l.longitude.isFinite())l.longitude else JSONObject.NULL)
          put("fixAt",l.time);put("fixElapsedNanos",l.elapsedRealtimeNanos)
          if(l.hasAccuracy()&&l.accuracy.isFinite())put("accuracyM",l.accuracy.toDouble())
          if(l.hasAltitude()&&l.altitude.isFinite())put("altitudeM",l.altitude)
          if(l.hasSpeed()&&l.speed.isFinite())put("speedMps",l.speed.toDouble())
          if(android.os.Build.VERSION.SDK_INT>=26&&l.hasVerticalAccuracy()&&l.verticalAccuracyMeters.isFinite())put("altitudeAccuracyM",l.verticalAccuracyMeters.toDouble())
          if(l.hasBearing()&&l.bearing.isFinite())put("bearingDegrees",l.bearing.toDouble())
        }.toString()
        if(reason==null){seq++;accepted++;last=l.time}
        db.insertOrThrow("observations",null,ContentValues().apply {
          put("ride",ride);put("interval",interval);put("fix",l.time);put("received",received);put("written",System.currentTimeMillis())
          if(reason==null)put("seq",seq) else putNull("seq")
          put("reason",reason);put("payload",payload)
        })
      }
      db.execSQL("UPDATE sessions SET seq=?,last_fix=?,last_write=? WHERE id=?",arrayOf<Any?>(seq,last,if(accepted>0)System.currentTimeMillis() else s.lastWrite,ride))
      event(db,ride,"batch_committed",JSONObject().put("delivered",locations.size).put("accepted",accepted).put("receivedAt",received).toString(),System.currentTimeMillis())
      db.setTransactionSuccessful();return accepted
    }finally{db.endTransaction()}
  }
  fun snapshot():JSONObject {
    val s=latest()?:return JSONObject().put("session",JSONObject.NULL)
    return JSONObject().put("session",JSONObject().put("id",s.id).put("state",s.state).put("startedAt",s.started).put("interval",s.interval).put("acceptAfter",s.acceptAfter).put("persistedPoints",s.seq).put("lastFixAt",s.lastFix).put("lastWriteAt",s.lastWrite))
  }
  /** Diagnostic export omits route coordinates. Paginated points are a separate explicit API. */
  fun events(ride:String,after:Long):JSONArray {
    val out=JSONArray();readableDatabase.rawQuery("SELECT id,at,kind,detail FROM events WHERE ride=? AND id>? ORDER BY id LIMIT 200",arrayOf(ride,after.toString())).use{
      while(it.moveToNext())out.put(JSONObject().put("id",it.getLong(0)).put("at",it.getLong(1)).put("kind",it.getString(2)).put("detail",it.getString(3)))
    };return out
  }
  fun points(ride:String,after:Long):JSONArray {
    val out=JSONArray();readableDatabase.rawQuery("SELECT seq,interval,fix,received,written,payload FROM observations WHERE ride=? AND seq>? ORDER BY seq LIMIT 200",arrayOf(ride,after.toString())).use{
      while(it.moveToNext())out.put(JSONObject().put("seq",it.getLong(0)).put("interval",it.getLong(1)).put("fixAt",it.getLong(2)).put("receivedAt",it.getLong(3)).put("writeAt",it.getLong(4)).put("point",JSONObject(it.getString(5))))
    };return out
  }
  /** A consistent page and control timeline; all rows remain until explicit discard. */
  fun projection(ride:String,after:Long):JSONObject {
    val db=readableDatabase;db.beginTransaction()
    try {
      val s=session(db,ride)
      if(s==null){db.setTransactionSuccessful();return JSONObject().put("session",JSONObject.NULL)}
      val ended=db.rawQuery("SELECT ended FROM sessions WHERE id=?",arrayOf(ride)).use{it.moveToFirst();if(it.isNull(0))null else it.getLong(0)}
      val controls=JSONArray()
      db.rawQuery("SELECT id,action,at FROM commands WHERE ride=? ORDER BY rowid",arrayOf(ride)).use{
        while(it.moveToNext())controls.put(JSONObject().put("id",it.getString(0)).put("action",it.getString(1)).put("at",it.getLong(2)))
      }
      val result=JSONObject().put("session",JSONObject().put("id",s.id).put("state",s.state).put("startedAt",s.started).put("endedAt",ended?:JSONObject.NULL)
        .put("interval",s.interval).put("acceptAfter",s.acceptAfter).put("persistedPoints",s.seq).put("lastFixAt",s.lastFix).put("lastWriteAt",s.lastWrite))
        .put("controls",controls).put("points",points(ride,after))
      db.setTransactionSuccessful();return result
    }finally{db.endTransaction()}
  }
  fun discard(ride:String) {
    val db=writableDatabase;db.beginTransaction()
    try {
      check(session(db,ride)?.state!="ACTIVE"){"End the native session before discard"}
      db.delete("observations","ride=?",arrayOf(ride));db.delete("events","ride=?",arrayOf(ride))
      db.delete("commands","ride=?",arrayOf(ride));db.delete("sessions","id=?",arrayOf(ride))
      db.setTransactionSuccessful()
    }finally{db.endTransaction()}
  }
  fun evidence(ride:String):JSONObject {
    val s=session(readableDatabase,ride)?:error("Unknown ride")
    val result=JSONObject().put("ride",ride).put("state",s.state).put("persistedPoints",s.seq).put("timestampNote","writeAt is transaction write time, not an exact filesystem durability timestamp")
    val counts=JSONObject();readableDatabase.rawQuery("SELECT coalesce(reason,'accepted'),count(*) FROM observations WHERE ride=? GROUP BY reason",arrayOf(ride)).use{while(it.moveToNext())counts.put(it.getString(0),it.getLong(1))}
    result.put("outcomes",counts)
    val gaps=JSONArray();var prev=0L;var prevInterval=-1L;var expected=1L;val missing=JSONArray()
    readableDatabase.rawQuery("SELECT seq,interval,fix FROM observations WHERE ride=? AND seq IS NOT NULL ORDER BY seq",arrayOf(ride)).use{while(it.moveToNext()){
      val seq=it.getLong(0);val interval=it.getLong(1);val fix=it.getLong(2)
      if(seq!=expected)missing.put(JSONObject().put("expected",expected).put("observed",seq));expected=seq+1
      if(interval==prevInterval&&fix-prev>10000)gaps.put(JSONObject().put("from",prev).put("to",fix).put("durationMs",fix-prev))
      prev=fix;prevInterval=interval
    }}
    val edges=JSONArray();var opened:Long?=null;var interval=0L
    fun closeInterval(until:Long) {
      val from=opened?:return
      readableDatabase.rawQuery("SELECT min(fix),max(fix) FROM observations WHERE ride=? AND interval=? AND seq IS NOT NULL",arrayOf(ride,interval.toString())).use {
        it.moveToFirst()
        if(it.isNull(0)){if(until-from>10000)edges.put(JSONObject().put("kind","empty_interval").put("from",from).put("to",until))}
        else {
          if(it.getLong(0)-from>10000)edges.put(JSONObject().put("kind","leading").put("from",from).put("to",it.getLong(0)))
          if(until-it.getLong(1)>10000)edges.put(JSONObject().put("kind","trailing").put("from",it.getLong(1)).put("to",until))
        }
      };opened=null
    }
    readableDatabase.rawQuery("SELECT at,kind FROM events WHERE ride=? AND kind IN ('command_start','command_resume','command_pause','command_end') ORDER BY id",arrayOf(ride)).use {
      while(it.moveToNext())when(it.getString(1)){
        "command_start","command_resume" -> if(opened==null){opened=it.getLong(0);interval++}
        else -> closeInterval(it.getLong(0))
      }
    }
    if(opened!=null)closeInterval(System.currentTimeMillis())
    return result.put("internalGapsOver10s",gaps).put("edgeGapsOver10s",edges).put("sequenceDiscontinuities",missing)
      .put("coverageStatus","Control/fix timestamps checked at 10s threshold; not proof of complete movement or provider health. Explicit pauses excluded.")
  }
}
