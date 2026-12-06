package expo.modules.tisvikesafety

import android.Manifest
import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.*
import org.json.JSONObject
import java.net.URL
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

/** Separate opt-in location relay. No SOS, microphone, calls, or SMS. Tokens live only in memory. */
class JourneyLocationService : Service(), LocationListener {
  private data class Session(val base:String,val owner:String,val expiry:Long)
  companion object {
    private const val CHANNEL="tisvike_journey_location_v1"
    private const val ID=8437
    private const val START="tisvike.journey.START"
    private const val STOP="tisvike.journey.STOP"
    private val main=Handler(Looper.getMainLooper())
    @Volatile private var requested:Session?=null
    @Volatile private var instance:JourneyLocationService?=null
    @Volatile private var state="idle"
    @Volatile private var lastPoint=0L
    @Volatile private var lastOwner:String?=null
    private fun safeOrigin(x:String):Boolean = Regex("https://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?").matches(x) && try { val u=URL(x); u.host.isNotBlank() && u.userInfo==null && u.port in -1..65535 } catch(_:Exception){false}
    @Synchronized fun launch(context:Context,base:String,owner:String,expiry:Long):Boolean {
      require(safeOrigin(base)&&Regex("[A-Za-z0-9_-]{32}").matches(owner)) { "Invalid private relay session" }
      val remaining=expiry-System.currentTimeMillis(); require(remaining in 1000L..1800000L) { "Session expired or exceeds 30 minutes" }
      check(requested==null&&instance==null) { "Stop existing journey sharing first" }
      val gps=context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED
      check(gps) { "Location permission required" }
      if(Build.VERSION.SDK_INT>=33)check(context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED){"Allow notifications to stop background sharing"}
      requested=Session(base,owner,expiry); lastOwner=owner;lastPoint=0L;state="starting"
      try{ val i=Intent(context,JourneyLocationService::class.java).setAction(START);if(Build.VERSION.SDK_INT>=26)context.startForegroundService(i) else context.startService(i) }
      catch(e:Exception){requested=null;state="start_failed";throw e};return true
    }
    fun stop(owner:String):Boolean { if(lastOwner!=owner)return false;main.post{if(lastOwner==owner){requested=null;instance?.stopSelf();if(instance==null)state="stopped"}};return true }
    fun snapshot(owner:String):Map<String,Any>{if(lastOwner!=owner)return mapOf("active" to false,"state" to "idle","lastPointAt" to 0L);return mapOf("active" to (requested!=null&&state in setOf("starting","listening","sending","shared","network_unavailable")),"state" to state,"lastPointAt" to lastPoint)}
    private fun request(s:Session,method:String,path:String,body:String?=null):Int {
      val c=URL(s.base+path).openConnection() as HttpsURLConnection
      try{c.instanceFollowRedirects=false;c.requestMethod=method;c.connectTimeout=6000;c.readTimeout=6000;c.setRequestProperty("Authorization","Bearer "+s.owner);c.setRequestProperty("Content-Type","application/json");if(body!=null){c.doOutput=true;c.outputStream.use{it.write(body.toByteArray(Charsets.UTF_8))}};return c.responseCode}finally{c.disconnect()}
    }
  }
  private val locations by lazy { getSystemService(Context.LOCATION_SERVICE) as LocationManager }
  private val notifications by lazy { getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager }
  private val worker=Executors.newSingleThreadExecutor()
  private var session:Session?=null
  private var wake:PowerManager.WakeLock?=null
  private var lastAttempt=0L
  @Volatile private var alive=false
  @Volatile private var sending=false
  private val deadline=Runnable{state="expired";stopSelf()}
  private val guard=object:Runnable{override fun run(){if(!alive)return;val s=session?:return;if(System.currentTimeMillis()>=s.expiry){state="expired";stopSelf();return};if(Build.VERSION.SDK_INT>=24&&!notifications.areNotificationsEnabled()){state="notifications_disabled";stopSelf();return};main.postDelayed(this,5000)}}
  override fun onBind(i:Intent?):IBinder?=null
  override fun onStartCommand(i:Intent?,flags:Int,startId:Int):Int {
    if(i?.action==STOP){requested=null;state="stopped";stopSelf();return START_NOT_STICKY}
    if(alive)return START_NOT_STICKY
    val s=requested;if(i?.action!=START||s==null){stopSelf();return START_NOT_STICKY}
    instance=this;session=s
    try{
      if(Build.VERSION.SDK_INT>=26)notifications.createNotificationChannel(NotificationChannel(CHANNEL,"Tisvike journey sharing",NotificationManager.IMPORTANCE_LOW))
      check(Build.VERSION.SDK_INT<24||notifications.areNotificationsEnabled()){"Allow journey notifications"}
      if(Build.VERSION.SDK_INT>=26)check((notifications.getNotificationChannel(CHANNEL)?.importance?:0)>NotificationManager.IMPORTANCE_NONE){"Enable journey notification channel"}
      val stop=PendingIntent.getService(this,ID,Intent(this,JourneyLocationService::class.java).setAction(STOP),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,CHANNEL)else Notification.Builder(this)
      val n=b.setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("Tisvike journey sharing").setContentText("Sharing your location until stopped or link expires").setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).addAction(Notification.Action.Builder(null,"Stop sharing",stop).build()).build()
      if(Build.VERSION.SDK_INT>=29)startForeground(ID,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)else startForeground(ID,n)
      val remain=s.expiry-System.currentTimeMillis();check(remain>0){"Session expired"};alive=true;state="listening"
      val pm=getSystemService(Context.POWER_SERVICE) as PowerManager;wake=pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Tisvike:JourneySharing").apply{acquire(remain+5000L)}
      var registered=false
      for(p in listOf(LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER)){try{if(locations.isProviderEnabled(p)){locations.requestLocationUpdates(p,5000L,10f,this,Looper.getMainLooper());registered=true}}catch(_:Exception){}}
      check(registered){"GPS providers unavailable"};main.postDelayed(deadline,remain);main.post(guard)
    }catch(_:Exception){state="start_failed";stopSelf()}
    return START_NOT_STICKY
  }
  override fun onLocationChanged(l:Location){
    val s=session?:return;if(!alive||requested!==s||sending||System.currentTimeMillis()>=s.expiry)return
    val age=SystemClock.elapsedRealtimeNanos()-l.elapsedRealtimeNanos;if(age<0||age>30_000_000_000L)return
    if(!l.latitude.isFinite()||!l.longitude.isFinite()||kotlin.math.abs(l.latitude)>90||kotlin.math.abs(l.longitude)>180||!l.hasAccuracy()||l.accuracy>150)return
    val elapsed=SystemClock.elapsedRealtime();if(elapsed-lastAttempt<5000L)return;lastAttempt=elapsed;sending=true;state="sending"
    val body=JSONObject().put("lat",l.latitude).put("lon",l.longitude).toString()
    worker.execute{try{if(alive&&requested===s&&System.currentTimeMillis()<s.expiry){val code=request(s,"POST","/api/point",body);if(alive&&requested===s){if(code in 200..299){lastPoint=System.currentTimeMillis();state="shared"}else if(code==404||code==403){state="expired";main.post{if(alive)stopSelf()}}else state="network_unavailable"}}}catch(_:Exception){if(alive)state="network_unavailable"}finally{sending=false}}
  }
  override fun onProviderEnabled(provider:String){}
  override fun onProviderDisabled(provider:String){}
  @Deprecated("Required by older Android versions") override fun onStatusChanged(provider:String?,status:Int,extras:Bundle?){}
  override fun onDestroy(){
    alive=false;main.removeCallbacks(deadline);main.removeCallbacks(guard);try{locations.removeUpdates(this)}catch(_:Exception){};try{if(wake?.isHeld==true)wake?.release()}catch(_:Exception){};wake=null
    val s=session;session=null;if(requested===s)requested=null;if(instance===this)instance=null;if(state !in setOf("expired","start_failed","notifications_disabled"))state="stopped"
    if(s!=null)try{worker.execute{try{request(s,"DELETE","/api/session")}catch(_:Exception){}}}catch(_:Exception){};worker.shutdown();super.onDestroy()
  }
}
