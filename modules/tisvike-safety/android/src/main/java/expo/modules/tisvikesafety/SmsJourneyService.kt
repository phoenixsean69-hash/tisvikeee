package expo.modules.tisvikesafety

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.*
import android.net.Uri
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/** Separate opt-in SMS location updates. Never restarts automatically or sends emergency SMS. */
class SmsJourneyService:Service(),LocationListener {
 private data class Session(val id:String,val phone:String,val started:Long)
 companion object {
  private const val CHANNEL="tisvike_sms_journey_v1"
  private const val NOTIFICATION=8438
  private const val START="tisvike.smsjourney.START"
  private const val STOP="tisvike.smsjourney.STOP"
  private val main=Handler(Looper.getMainLooper())
  @Volatile private var requested:Session?=null
  @Volatile private var instance:SmsJourneyService?=null
  @Volatile private var lastId=""
  @Volatile private var state="idle"
  @Volatile private var attempts=0
  @Volatile private var submitted=0
  @Synchronized fun launch(context:Context,phone:String):String {
   val to=SafetyActions.sanitize(phone)?:error("Invalid trusted contact")
   check(requested==null&&instance==null){"Stop existing SMS sharing first"}
   check(context.checkSelfPermission(Manifest.permission.SEND_SMS)==PackageManager.PERMISSION_GRANTED){"Allow SMS permission"}
   check(context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED){"Allow location permission"}
   if(Build.VERSION.SDK_INT>=33)check(context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED){"Allow stop notification"}
   val s=Session(UUID.randomUUID().toString(),to,SystemClock.elapsedRealtime());requested=s;lastId=s.id;state="starting";attempts=0;submitted=0
   try {val i=Intent(context,SmsJourneyService::class.java).setAction(START).putExtra("session",s.id);if(Build.VERSION.SDK_INT>=26)context.startForegroundService(i)else context.startService(i)}catch(e:Exception){requested=null;state="start_failed";throw e};return s.id
  }
  @Synchronized fun stop(id:String):Boolean {if(lastId!=id)return false;requested=null;state="stopped";main.post{if(lastId==id)instance?.stopSelf()};return true}
  fun status(id:String):Map<String,Any>{if(id!=lastId)return mapOf("active" to false,"state" to "idle","attempts" to 0,"submitted" to 0);return mapOf("active" to (requested!=null),"state" to state,"attempts" to attempts,"submitted" to submitted)}
 }
 private val locations by lazy{getSystemService(Context.LOCATION_SERVICE) as LocationManager}
 private val notifications by lazy{getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager}
 private var session:Session?=null
 private var lastAttempt=0L
 private var wake:PowerManager.WakeLock?=null
 private var alive=false
 private val guard=object:Runnable{override fun run(){val s=session?:return;if(!alive)return;if(requested!==s||SystemClock.elapsedRealtime()-s.started>=SmsJourneyPolicy.WINDOW||attempts>=SmsJourneyPolicy.MAX_ATTEMPTS){finish("finished");return};if(Build.VERSION.SDK_INT>=24&&!notifications.areNotificationsEnabled()||Build.VERSION.SDK_INT>=26&&(notifications.getNotificationChannel(CHANNEL)?.importance?:0)==NotificationManager.IMPORTANCE_NONE){finish("notifications_disabled");return};if(checkSelfPermission(Manifest.permission.SEND_SMS)!=PackageManager.PERMISSION_GRANTED){finish("permission_revoked");return};main.postDelayed(this,5000)}}
 private fun finish(reason:String){if(lastId==session?.id){state=reason;requested=null};stopSelf()}
 override fun onBind(intent:Intent?):IBinder?=null
 override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int {
  if(intent?.action==STOP){if(intent.getStringExtra("session")==session?.id)finish("stopped");else if(session==null)stopSelf();return START_NOT_STICKY}
  if(alive)return START_NOT_STICKY
  val s=requested;if(intent?.action!=START||s==null||intent.getStringExtra("session")!=s.id){stopSelf();return START_NOT_STICKY}
  instance=this;session=s
  try{
   if(Build.VERSION.SDK_INT>=26)notifications.createNotificationChannel(NotificationChannel(CHANNEL,"Tisvike SMS journey sharing",NotificationManager.IMPORTANCE_LOW))
   check(Build.VERSION.SDK_INT<24||notifications.areNotificationsEnabled()){"Allow notifications"}
   if(Build.VERSION.SDK_INT>=26)check((notifications.getNotificationChannel(CHANNEL)?.importance?:0)>NotificationManager.IMPORTANCE_NONE){"Enable SMS journey notifications"}
   val stop=PendingIntent.getService(this,NOTIFICATION,Intent(this,SmsJourneyService::class.java).setAction(STOP).setData(Uri.parse("tisvike://smsjourney/"+s.id)).putExtra("session",s.id),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
   val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,CHANNEL)else Notification.Builder(this)
   val n=b.setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("Tisvike SMS journey sharing").setContentText("Up to six SMS attempts; stop at any time").setOngoing(true).setVisibility(Notification.VISIBILITY_PRIVATE).addAction(Notification.Action.Builder(null,"Stop sharing",stop).build()).build()
   if(Build.VERSION.SDK_INT>=29)startForeground(NOTIFICATION,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)else startForeground(NOTIFICATION,n)
   val remaining=SmsJourneyPolicy.WINDOW-(SystemClock.elapsedRealtime()-s.started);check(remaining>0)
   alive=true;state="waiting for fresh GPS"
   wake=(getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Tisvike:SmsJourney").apply{acquire(remaining+5000)}
   var registered=false
   for(p in listOf(LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER)){try{if(locations.isProviderEnabled(p)){locations.requestLocationUpdates(p,10000L,0f,this,Looper.getMainLooper());registered=true}}catch(_:Exception){}}
   check(registered){"No GPS provider"};main.post(guard)
  }catch(_:Exception){finish("start_failed")};return START_NOT_STICKY
 }
 override fun onLocationChanged(l:Location){
  val s=session?:return;if(!alive||requested!==s||!l.hasAccuracy()||!l.latitude.isFinite()||!l.longitude.isFinite()||l.latitude !in -90.0..90.0||l.longitude !in -180.0..180.0)return
  val now=SystemClock.elapsedRealtime();val age=(SystemClock.elapsedRealtimeNanos()-l.elapsedRealtimeNanos)/1000000L
  val checking=getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE).getBoolean("checking",false)
  if(!SmsJourneyPolicy.eligible(now,s.started,lastAttempt,attempts,age,l.accuracy,checking))return
  // Reserve an attempt before touching the SMS bridge. No automatic retry bursts.
  if(requested!==s)return;lastAttempt=now;attempts++;state="submitting"
  try{val fmt=SimpleDateFormat("yyyy-MM-dd HH:mm",Locale.US).apply{timeZone=TimeZone.getTimeZone("UTC")};val msg=SmsJourneyPolicy.message(l.latitude,l.longitude,fmt.format(Date(l.time)),l.accuracy);SafetyActions.sendSms(this,s.phone,msg);submitted++;state="submitted to Android; delivery unconfirmed"}catch(_:Exception){state="SMS attempt failed; next attempt at least 5 minutes later"}
  if(attempts>=SmsJourneyPolicy.MAX_ATTEMPTS)finish("attempt limit reached")
 }
 override fun onProviderEnabled(provider:String){}
 override fun onProviderDisabled(provider:String){}
 @Deprecated("Older Android") override fun onStatusChanged(provider:String?,status:Int,extras:Bundle?){}
 override fun onDestroy(){alive=false;main.removeCallbacks(guard);try{locations.removeUpdates(this)}catch(_:Exception){};try{if(wake?.isHeld==true)wake?.release()}catch(_:Exception){};wake=null;val s=session;session=null;if(requested===s){requested=null;state="stopped"};if(instance===this)instance=null;super.onDestroy()}
}
