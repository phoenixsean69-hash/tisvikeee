package expo.modules.tisvikesafety

import android.Manifest
import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.*
import java.util.UUID

/** User-started, bounded microphone service; no dispatch, network, location or audio retention. */
class PersonalLockedService : Service() {
    companion object {
        private const val ID=8462
        private const val CHANNEL="tisvike_inzwi_personal"
        private const val STOP="tisvike.inzwi.personal.stop"
        private const val LIMIT=600000L
        private val gate=Any()
        @Volatile private var token=""
        @Volatile private var cancelled=false
        private var owner=""
        private var report:Map<String,Any> = mapOf("active" to false,"status" to "idle")
        fun active()=token.isNotEmpty()
        private fun safe(c:Context)= !c.getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE).getBoolean("armed",false)
        fun launch(c:Context,id:String):Boolean = synchronized(gate){
            check(!active()&&!PersonalVoiceAndroid.isBusy()){ "Stop other Inzwi sessions first" }
            check(c.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED){"Microphone permission required"}
            check(c.getSystemService(NotificationManager::class.java).areNotificationsEnabled()){"Notifications required"}
            check(safe(c)&&InzwiService.snapshot(id)["active"]!=true){"Stop other listening sessions first"}
            check(PersonalVoiceAndroid.info(c,id)["ready"]==true){"Enrol every phrase first"}
            owner=id;cancelled=false;token=UUID.randomUUID().toString();report=mapOf("status" to "starting","active" to true)
            try{val intent=Intent(c,PersonalLockedService::class.java).putExtra("token",token);if(Build.VERSION.SDK_INT>=26)c.startForegroundService(intent) else c.startService(intent)}catch(e:Exception){token="";report=mapOf("status" to "failed","active" to false,"error" to "Could not start microphone service");throw e}
            true
        }
        fun stop(){synchronized(gate){if(active()){cancelled=true;report=report+mapOf("active" to false,"status" to "stopped")}};PersonalVoiceAndroid.cancelLocked()}
        fun snapshot(id:String):Map<String,Any> = synchronized(gate){if(id!=owner)mapOf("active" to false,"status" to "idle") else report}
    }
    private val main=Handler(Looper.getMainLooper())
    private val nm by lazy{getSystemService(NotificationManager::class.java)}
    @Volatile private var ownToken=""
    private var ownOwner=""
    @Volatile private var deadline=0L
    private var wake:PowerManager.WakeLock?=null
    private var shownPhase="wake"
    private var stopAction:PendingIntent?=null
    @Volatile private var running=false
    private fun valid()=running&&ownToken==token&&!cancelled&&SystemClock.elapsedRealtime()<deadline&&safe(this)&&InzwiService.snapshot(ownOwner)["active"]!=true&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED&&nm.areNotificationsEnabled()&&(Build.VERSION.SDK_INT<26||(nm.getNotificationChannel(CHANNEL)?.importance?:0)>NotificationManager.IMPORTANCE_NONE)
    override fun onBind(intent:Intent?):IBinder?=null
    override fun onCreate(){super.onCreate();if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(NotificationChannel(CHANNEL,"Inzwi listening",NotificationManager.IMPORTANCE_LOW))}
    override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
        if(intent?.action==STOP){if(intent.getStringExtra("token")==token&&token.isNotEmpty()){stop();finish("stopped")}else if(!running)stopSelf();return START_NOT_STICKY}
        val t=intent?.getStringExtra("token")
        if(t.isNullOrEmpty()||t!=token){stopSelf();return START_NOT_STICKY}
        if(running)return START_NOT_STICKY
        ownToken=t;ownOwner=synchronized(gate){owner};deadline=SystemClock.elapsedRealtime()+LIMIT;running=true
        try{
            val p=PendingIntent.getService(this,ID,Intent(this,PersonalLockedService::class.java).setAction(STOP).putExtra("token",ownToken),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            stopAction=p
            val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,CHANNEL) else Notification.Builder(this)
            val notification=b.setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("Inzwi is listening").setContentText("Microphone active for up to 10 minutes. Stop at any time.").setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).addAction(Notification.Action.Builder(null,"Stop",p).build()).build()
            if(Build.VERSION.SDK_INT>=30)startForeground(ID,notification,ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(ID,notification)
            check(valid()){ "Listening cancelled or permission unavailable" }
            wake=(getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Tisvike:PersonalInzwi").apply{acquire(LIMIT+5000L)}
            PersonalVoiceAndroid.startLockedStream(applicationContext,ownOwner){valid()}
            main.post(watchdog)
        }catch(e:Exception){finish(if(cancelled)"stopped" else "failed",e.message.orEmpty().take(180))}
        return START_NOT_STICKY
    }
    private val watchdog=object:Runnable{override fun run(){
        if(!valid()){finish(if(SystemClock.elapsedRealtime()>=deadline)"expired" else "stopped");return}
        val s=PersonalVoiceAndroid.streamStatus(ownOwner)
        synchronized(gate){if(ownToken==token&&!cancelled)report=s}
        val phase=s["dialoguePhase"]?.toString()?:"wake"
        if(phase!=shownPhase){shownPhase=phase;val message=when(phase){"intent"->"Say Ndinoda kuenda kumba or Nditsvagire mota";"confirm"->"Say Hongu or Kanzura";"review"->"Unlock Tisvike to review your ride. Nothing sent.";"cancelled"->"Ride suggestion cancelled";else->"Listening for Tisvike"};try{val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this@PersonalLockedService,CHANNEL) else Notification.Builder(this@PersonalLockedService);val p=stopAction;if(p!=null)nm.notify(ID,b.setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("Inzwi is listening").setContentText(message).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).addAction(Notification.Action.Builder(null,"Stop",p).build()).build())}catch(_:Exception){finish("failed","Could not update listening notification");return}}
        if(s["active"]!=true){finish(s["status"]?.toString()?:"finished",s["error"]?.toString().orEmpty());return}
        main.postDelayed(this,250L)
    }}
    private fun finish(status:String,error:String=""){
        running=false;PersonalVoiceAndroid.cancelLocked();synchronized(gate){if(ownToken==token){cancelled=true;report=report+mapOf("active" to false,"status" to status,"error" to error,"reviewReady" to false,"dialoguePhase" to "wake","rideIntent" to "","lastCommand" to "","dialogueRemainingMs" to 0.0)}};stopSelf()
    }
    override fun onTaskRemoved(rootIntent:Intent?){finish("stopped");super.onTaskRemoved(rootIntent)}
    override fun onDestroy(){running=false;main.removeCallbacksAndMessages(null);PersonalVoiceAndroid.cancelLocked();try{if(wake?.isHeld==true)wake?.release()}catch(_:Exception){};synchronized(gate){if(ownToken==token){if(report["active"]==true)report=report+mapOf("active" to false,"status" to "stopped");token="";cancelled=false}};stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy()}
}
