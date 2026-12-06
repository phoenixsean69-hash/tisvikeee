package expo.modules.tisvikesafety

import android.Manifest
import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.*
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.util.UUID
import kotlin.math.*

/** Research-only, opt-in microphone service. No GPS, networking, SMS, calls or bookings. */
class InzwiService : Service() {
  companion object {
    private const val ID=8461
    private const val CHANNEL="tisvike_inzwi_test"
    private const val STOP="tisvike.inzwi.stop"
    private val gate=Any()
    @Volatile private var owner=""
    @Volatile private var token=""
    @Volatile private var state="idle"
    @Volatile private var phrase=""
    @Volatile private var score=0.0
    @Volatile private var language=""
    fun snapshot(id:String):Map<String,Any> = synchronized(gate) {
      if(id!=owner)mapOf("active" to false,"status" to "idle") else mapOf("active" to token.isNotEmpty(),"status" to state,"phrase" to phrase,"score" to score,"language" to language)
    }
    fun arm(context:Context,id:String):String = synchronized(gate) {
      require(id.matches(Regex("[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}")))
      check(token.isEmpty()){ "Stop the previous Inzwi session first" }
      check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED){"Microphone permission required"}
      check(context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()){ "Notifications required" }
      val monitor=context.getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE)
      check(!monitor.getBoolean("armed",false)){"Stop safety monitoring before this recognition test"}
      owner=id;token=UUID.randomUUID().toString();state="starting";phrase="";score=0.0;language=""
      try{val i=Intent(context,InzwiService::class.java).putExtra("token",token);if(Build.VERSION.SDK_INT>=26)context.startForegroundService(i) else context.startService(i)}catch(e:Exception){token="";state="failed";throw e}
      "starting"
    }
    fun disarm(context:Context){synchronized(gate){if(token.isNotEmpty()){token="";state="stopped"}};context.stopService(Intent(context,InzwiService::class.java))}
  }
  private val main=Handler(Looper.getMainLooper())
  private val nm by lazy{getSystemService(NotificationManager::class.java)}
  private var ownToken=""
  private var deadline=0L
  private var confirmUntil=0L
  private var phase="wake"
  private var tts:TextToSpeech?=null
  private var shona=false
  private var promptId=""
  private var continuation:(()->Unit)?=null
  private var wake:PowerManager.WakeLock?=null
  @Volatile private var running=false
  @Volatile private var paused=true
  @Volatile private var epoch=0
  @Volatile private var recorder:AudioRecord?=null
  private var worker:Thread?=null
  private fun now()=SystemClock.elapsedRealtime()
  private fun valid()=running&&ownToken.isNotEmpty()&&token==ownToken&&now()<deadline
  private fun update(s:String){synchronized(gate){if(token==ownToken)state=s}}
  private fun notificationOk()=nm.areNotificationsEnabled()&&(Build.VERSION.SDK_INT<26||(nm.getNotificationChannel(CHANNEL)?.importance?:0)>NotificationManager.IMPORTANCE_NONE)
  private fun safetyActive()=getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE).getBoolean("armed",false)
  override fun onBind(intent:Intent?):IBinder?=null
  override fun onCreate(){super.onCreate();if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(NotificationChannel(CHANNEL,"Inzwi voice recognition test",NotificationManager.IMPORTANCE_LOW))}
  override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
    if(intent?.action==STOP){finish("stopped");return START_NOT_STICKY}
    val t=intent?.getStringExtra("token")
    if(t==null||t!=token||t.isEmpty()){stopSelf();return START_NOT_STICKY}
    if(running)return START_NOT_STICKY
    ownToken=t;deadline=now()+600000;running=true
    try{
      check(notificationOk()&&!safetyActive())
      val p=PendingIntent.getService(this,ID,Intent(this,InzwiService::class.java).setAction(STOP),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,CHANNEL) else Notification.Builder(this)
      val n=b.setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("TISVIKE Inzwi — listening test").setContentText("Microphone active. No rides or messages. Tap Stop to end.").setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).addAction(Notification.Action.Builder(null,"Stop",p).build()).build()
      if(Build.VERSION.SDK_INT>=30)startForeground(ID,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(ID,n)
      wake=(getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Tisvike:InzwiTest").apply{acquire(610000)}
      tts=TextToSpeech(applicationContext){result->main.post{if(valid())initVoice(result)}}
      main.postDelayed({if(valid()&&state=="starting")finish("voice_unavailable")},15000)
      main.post(watchdog)
    }catch(_:Exception){finish("failed")}
    return START_NOT_STICKY
  }
  private val watchdog=object:Runnable{override fun run(){if(!valid()){finish(if(now()>=deadline)"expired" else "stopped");return};if(!notificationOk()||safetyActive()||checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){finish("stopped");return};if(phase=="confirm"&&confirmUntil>0&&now()>confirmUntil&&!paused){phase="wake";confirmUntil=0;prompt("Chikumbiro chapera. Ndiri kukuteerera.","Confirmation expired. Listening again."){resumeListening()}};main.postDelayed(this,500)}}
  private fun initVoice(result:Int){
    val v=tts?:return
    if(result!=TextToSpeech.SUCCESS){finish("voice_unavailable");return}
    val sn=Locale("sn","ZW")
    // Only select a locally installed voice; never send speech to a network TTS engine.
    val voices=try{v.voices?:emptySet()}catch(_:Exception){emptySet()}
    val chosen=voices.firstOrNull{it.locale.language==sn.language&&!it.isNetworkConnectionRequired}?:voices.firstOrNull{it.locale.language=="en"&&!it.isNetworkConnectionRequired}
    if(chosen==null||v.setVoice(chosen)!=TextToSpeech.SUCCESS){finish("voice_unavailable");return}
    shona=chosen.locale.language=="sn";synchronized(gate){if(token==ownToken)language=if(shona)"Shona" else "English"}
    v.setOnUtteranceProgressListener(object:UtteranceProgressListener(){override fun onStart(id:String?){};override fun onDone(id:String?){main.post{if(valid()&&id==promptId){val next=continuation;continuation=null;promptId="";main.postDelayed({if(valid())next?.invoke()},300)}}};@Deprecated("Deprecated in Java") override fun onError(id:String?){main.post{if(valid()&&id==promptId)finish("voice_unavailable")}}})
    startAudio()
    prompt("Ndiri kukuteerera. Uku kuyedza chete.","Inzwi is listening. This is a test only."){resumeListening()}
  }
  private fun prompt(sn:String,en:String,next:()->Unit){
    if(!valid())return;paused=true;epoch++;promptId=UUID.randomUUID().toString();val id=promptId;continuation=next
    if(tts?.speak(if(shona)sn else en,TextToSpeech.QUEUE_FLUSH,null,id)!=TextToSpeech.SUCCESS){finish("voice_unavailable");return}
    main.postDelayed({if(valid()&&promptId==id)finish("voice_unavailable")},20000)
  }
  private fun resumeListening(){if(!valid())return;epoch++;paused=false;update(if(phase=="confirm")"awaiting_confirmation" else "listening")}
  private fun startAudio(){
    worker=Thread({
      var rec:AudioRecord?=null
      try{
        val model=assets.open("inzwi-v1.txt").bufferedReader().use{InzwiModel(it)}
        val minBuf=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT)
        require(minBuf>0)
        rec=AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,max(minBuf,6400));recorder=rec
        if(!valid())return@Thread
        check(rec.state==AudioRecord.STATE_INITIALIZED);rec.startRecording();check(rec.recordingState==AudioRecord.RECORDSTATE_RECORDING)
        val chunk=ShortArray(320);val segment=InzwiSegmenter();var seen=-1
        while(valid()){
          var got=0
          while(got<chunk.size&&valid()){val count=rec.read(chunk,got,chunk.size-got);if(count<=0)error("audio_read");got+=count}
          if(!valid())break
          val e=epoch;if(e!=seen){segment.reset();seen=e}
          if(paused||got!=chunk.size)continue
          val audio=segment.feed(chunk)?:continue
          val p=model.predict(audio);val order=p.indices.sortedByDescending{p[it]};val best=order[0]
          // Closed-set score, not a calibrated probability. These thresholds are experimental.
          if(p[best]<.80||p[best]-p[order[1]]<.25)continue
          main.post{if(valid()&&!paused&&epoch==e)recognized(best,p[best])}
        }
      }catch(_:Exception){main.post{if(valid())finish("microphone_or_model_unavailable")}}
      finally{try{rec?.stop()}catch(_:Exception){};try{rec?.release()}catch(_:Exception){};recorder=null}
    },"InzwiAudio").apply{start()}
  }
  private fun recognized(i:Int,s:Double){
    synchronized(gate){if(token!=ownToken)return;phrase=InzwiModel.labels[i];score=s}
    if(i==4){phase="done";update("cancelled");prompt("Chikumbiro chakanzurwa.","Test cancelled."){finish("cancelled")};return}
    if(phase=="wake"){
      if(i==0){update("wake_detected");prompt("Ndiri kukuteerera.","I am listening."){resumeListening()}}
      else if(i==1||i==2){phase="confirm";confirmUntil=0;update("ride_detected");prompt("Munoda kuti ndikutsvagirei mota here? Iti hongu kana kanzura.","Do you want a ride? Say Hongu or Kanzura. This is a test."){confirmUntil=now()+20000;resumeListening()}}
    }else if(phase=="confirm"&&i==3&&confirmUntil>0&&now()<=confirmUntil){phase="done";update("test_confirmed");prompt("Kuyedza kwapera. Hapana chikumbiro chatumirwa.","Test complete. No ride or message was sent."){finish("test_confirmed")}}
  }
  private fun finish(s:String){running=false;paused=true;synchronized(gate){if(ownToken==token&&token.isNotEmpty()){state=s;token=""}};stopSelf()}
  override fun onDestroy(){running=false;paused=true;main.removeCallbacksAndMessages(null);try{recorder?.stop()}catch(_:Exception){};try{tts?.stop();tts?.shutdown()}catch(_:Exception){};try{if(wake?.isHeld==true)wake?.release()}catch(_:Exception){};synchronized(gate){if(ownToken==token&&token.isNotEmpty()){state="stopped";token=""}};stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy()}
}

