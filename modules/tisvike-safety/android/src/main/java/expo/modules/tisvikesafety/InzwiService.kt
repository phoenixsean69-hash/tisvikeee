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
import android.media.AudioManager
import android.media.ToneGenerator
import android.util.Log
import android.os.*
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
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
    private var stopping=false
    private var detail=""
    private var voiceDetail=""
    private var audioStage="idle"
    private var chunks=0L
    private var peak=0
    private var candidate=""
    private var candidateScore=0.0
    private var candidateAccepted=false
    fun snapshot(id:String):Map<String,Any> = synchronized(gate) {
      if(id!=owner)mapOf("active" to false,"status" to "idle","diagnosticVersion" to 2) else mapOf("active" to token.isNotEmpty(),"status" to state,"phrase" to phrase,"score" to score,"language" to language,"detail" to detail,"voiceDetail" to voiceDetail,"audioStage" to audioStage,"chunks" to chunks.toDouble(),"peak" to peak,"candidate" to candidate,"candidateScore" to candidateScore,"candidateAccepted" to candidateAccepted,"diagnosticVersion" to 2)
    }
    fun arm(context:Context,id:String):String = synchronized(gate) {
      require(id.matches(Regex("[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}")))
      check(token.isEmpty()&&!stopping){ "Previous Inzwi session is still stopping; try again shortly" }
      check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED){"Microphone permission required"}
      check(context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()){ "Notifications required" }
      val monitor=context.getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE)
      check(!monitor.getBoolean("armed",false)){"Stop safety monitoring before this recognition test"}
      owner=id;token=UUID.randomUUID().toString();state="starting";phrase="";score=0.0;language="Beep cues";detail="";voiceDetail="Checking optional offline voice";audioStage="starting";chunks=0;peak=0;candidate="";candidateScore=0.0;candidateAccepted=false
      try{val i=Intent(context,InzwiService::class.java).putExtra("token",token);if(Build.VERSION.SDK_INT>=26)context.startForegroundService(i) else context.startService(i)}catch(e:Exception){token="";state="failed";detail="Service launch: ${e.javaClass.simpleName}: ${e.message.orEmpty().take(300)}";Log.e("Inzwi",detail,e);throw e}
      "starting"
    }
    fun disarm(context:Context){synchronized(gate){if(token.isNotEmpty()){stopping=true;token="";state="stopped";audioStage="stopped"}};if(!context.stopService(Intent(context,InzwiService::class.java))){synchronized(gate){if(token.isEmpty())stopping=false}}}
  }
  private val main=Handler(Looper.getMainLooper())
  private val nm by lazy{getSystemService(NotificationManager::class.java)}
  private var ownToken=""
  private var deadline=0L
  private var confirmUntil=0L
  private var phase="wake"
  private var tts:TextToSpeech?=null
  private var shona=false
  private var voiceReady=false
  private var tone:ToneGenerator?=null
  private var voiceAttemptExpired=false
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
  private fun reportVoice(message:String){synchronized(gate){if(token==ownToken)voiceDetail=message}}
  private fun reportStage(message:String){synchronized(gate){if(token==ownToken)audioStage=message}}
  private fun fail(stage:String,e:Exception){
    val message="$stage: ${e.javaClass.simpleName}: ${e.message.orEmpty().take(300)}"
    Log.e("Inzwi",message,e)
    synchronized(gate){if(token==ownToken)detail=message}
    finish("failed")
  }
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
      check(notificationOk()){ "Listening notification is disabled" };check(!safetyActive()){ "Stop safety monitoring first" }
      val p=PendingIntent.getService(this,ID,Intent(this,InzwiService::class.java).setAction(STOP),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,CHANNEL) else Notification.Builder(this)
      val n=b.setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("TISVIKE Inzwi — listening test").setContentText("Microphone active. No rides or messages. Tap Stop to end.").setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).addAction(Notification.Action.Builder(null,"Stop",p).build()).build()
      if(Build.VERSION.SDK_INT>=30)startForeground(ID,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(ID,n)
      wake=(getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Tisvike:InzwiTest").apply{acquire(610000)}
      // Audio/model initialization never waits for speech synthesis.
      startAudio()
      main.postDelayed({if(valid()&&state=="starting")fail("Audio startup",IllegalStateException("Model or microphone startup timed out"))},20000)
      main.post(watchdog)
      // Optional offline TTS. A missing voice must not stop recognition.
      try{tts=TextToSpeech(applicationContext){result->main.post{if(valid()&&!voiceAttemptExpired)initVoice(result)}}}catch(e:Exception){disableVoice("TTS initialization: ${e.javaClass.simpleName}: ${e.message.orEmpty()}")}
      main.postDelayed({if(valid()&&!voiceReady&&!voiceAttemptExpired)disableVoice("Offline voice initialization timed out")},5000)
    }catch(e:Exception){fail("Foreground service startup",e)}
    return START_NOT_STICKY
  }
  private val watchdog=object:Runnable{override fun run(){if(!valid()){finish(if(now()>=deadline)"expired" else "stopped");return};if(!notificationOk()||safetyActive()||checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){synchronized(gate){if(token==ownToken)detail="Stopped: notification or microphone permission revoked, or safety monitor started"};finish("stopped");return};if(phase=="confirm"&&confirmUntil>0&&now()>confirmUntil&&!paused){phase="wake";confirmUntil=0;prompt("Chikumbiro chapera. Ndiri kukuteerera.","Confirmation expired. Listening again."){resumeListening()}};main.postDelayed(this,500)}}
  private fun disableVoice(reason:String){
    voiceReady=false;voiceAttemptExpired=true
    reportVoice(reason.take(350));synchronized(gate){if(token==ownToken)language="Beep cues"}
    Log.w("Inzwi",reason.take(350))
    try{tts?.stop();tts?.shutdown()}catch(_:Exception){};tts=null
  }
  private fun initVoice(result:Int){
    try{
      val v=tts?:return
      if(result!=TextToSpeech.SUCCESS){disableVoice("TTS initialization returned $result");return}
      val voices=v.voices?:emptySet()
      val chosen=voices.firstOrNull{it.locale.language=="sn"&&!it.isNetworkConnectionRequired}?:voices.firstOrNull{it.locale.language=="en"&&!it.isNetworkConnectionRequired}
      if(chosen==null){disableVoice("No installed offline Shona or English speaking voice");return}
      val resultCode=v.setVoice(chosen)
      if(resultCode!=TextToSpeech.SUCCESS){disableVoice("Offline setVoice returned $resultCode");return}
      shona=chosen.locale.language=="sn"
      val listenerResult=v.setOnUtteranceProgressListener(object:UtteranceProgressListener(){
        override fun onStart(id:String?){}
        override fun onDone(id:String?){main.post{if(valid()&&id==promptId&&promptMode=="tts"){val key=promptId;main.postDelayed({if(valid()&&key==promptId&&promptMode=="tts")completePrompt(key)},300)}}}
        @Deprecated("Deprecated in Java") override fun onError(id:String?){main.post{if(valid()&&id==promptId)fallbackPrompt(promptId,"Offline speech playback failed")}}
        override fun onError(id:String?,errorCode:Int){main.post{if(valid()&&id==promptId)fallbackPrompt(promptId,"Offline speech playback error $errorCode")}}
      })
      if(listenerResult!=TextToSpeech.SUCCESS){disableVoice("TTS listener returned $listenerResult");return}
      voiceReady=true;reportVoice("Offline ${if(shona)"Shona" else "English"} voice available")
      synchronized(gate){if(token==ownToken)language=if(shona)"Shona" else "English"}
    }catch(e:Exception){disableVoice("TTS setup: ${e.javaClass.simpleName}: ${e.message.orEmpty()}")}
  }
  private var promptBeeps=1
  private var promptMode=""
  private fun completePrompt(id:String){
    if(!valid()||id!=promptId)return
    val next=continuation;continuation=null;promptId="";promptMode="";next?.invoke()
  }
  private fun beepPrompt(id:String){
    if(!valid()||id!=promptId)return
    promptMode="beep"
    try{
      if(tone==null)tone=ToneGenerator(AudioManager.STREAM_MUSIC,75)
      for(i in 0 until promptBeeps){main.postDelayed({
        if(valid()&&id==promptId)try{
          if(tone?.startTone(ToneGenerator.TONE_PROP_BEEP,160)!=true)reportVoice("Tone playback unavailable; use on-screen status")
        }catch(e:Exception){reportVoice("Tone playback: ${e.javaClass.simpleName}; use on-screen status")}
      },i*300L)}
    }catch(e:Exception){reportVoice("Tone initialization: ${e.javaClass.simpleName}; use on-screen status")}
    // Do not classify the device's own cue; reset the segmenter before resuming.
    main.postDelayed({completePrompt(id)},promptBeeps*300L+350L)
  }
  private fun fallbackPrompt(id:String,reason:String){
    if(!valid()||id!=promptId||promptMode!="tts")return
    promptMode="beep";disableVoice(reason);beepPrompt(id)
  }
  private fun prompt(sn:String,en:String,next:()->Unit){
    if(!valid())return;paused=true;epoch++;promptId=UUID.randomUUID().toString();val id=promptId;continuation=next
    promptBeeps=when(state){"ride_detected"->2;"test_confirmed","cancelled"->3;else->1}
    if(!voiceReady){beepPrompt(id);return}
    promptMode="tts"
    try{
      val result=tts?.speak(if(shona)sn else en,TextToSpeech.QUEUE_FLUSH,null,id)
      if(result!=TextToSpeech.SUCCESS){fallbackPrompt(id,"TTS speak returned $result");return}
    }catch(e:Exception){fallbackPrompt(id,"TTS speak: ${e.javaClass.simpleName}: ${e.message.orEmpty()}");return}
    main.postDelayed({if(valid()&&promptId==id&&promptMode=="tts")fallbackPrompt(id,"Offline speech playback timed out")},10000)
  }
  private fun resumeListening(){if(!valid())return;epoch++;paused=false;update(if(phase=="confirm")"awaiting_confirmation" else "listening")}
  private fun startAudio(){
    worker=Thread({
      var rec:AudioRecord?=null
      var stage="Model loading"
      try{
        reportStage("Loading model")
        val model=assets.open("inzwi-v1.txt").bufferedReader().use{InzwiModel(it)}
        stage="Microphone initialization";reportStage("Model loaded; opening microphone")
        val minBuf=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT)
        require(minBuf>0){"AudioRecord minimum buffer returned $minBuf"}
        rec=AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,max(minBuf,6400));recorder=rec
        if(!valid())return@Thread
        check(rec.state==AudioRecord.STATE_INITIALIZED){"AudioRecord was not initialized"};rec.startRecording();check(rec.recordingState==AudioRecord.RECORDSTATE_RECORDING){"AudioRecord did not start recording"}
        stage="Microphone reading";reportStage("Model loaded; microphone recording")
        main.post{if(valid()){update("ready_prompt");prompt("Ndiri kukuteerera. Uku kuyedza chete.","Inzwi is listening. This is a test only."){resumeListening()}}}
        val chunk=ShortArray(320);val segment=InzwiSegmenter();var seen=-1;var countChunks=0L;var blockPeak=0;var lastReport=now()
        while(valid()){
          var got=0
          while(got<chunk.size&&valid()){val count=rec.read(chunk,got,chunk.size-got);if(count<=0)error("AudioRecord.read returned $count");got+=count}
          if(!valid())break
          countChunks++;for(sample in chunk)blockPeak=max(blockPeak,abs(sample.toInt()))
          if(now()-lastReport>=500){synchronized(gate){if(token==ownToken){chunks=countChunks;peak=blockPeak}};lastReport=now();blockPeak=0}
          val e=epoch;if(e!=seen){segment.reset();seen=e}
          if(paused||got!=chunk.size)continue
          val audio=segment.feed(chunk)?:continue
          stage="Model inference";val p=model.predict(audio);stage="Microphone reading";val order=p.indices.sortedByDescending{p[it]};val best=order[0]
          // Closed-set score, not a calibrated probability. These thresholds are experimental.
          val accepted=p[best]>=.80&&p[best]-p[order[1]]>=.25
          synchronized(gate){if(token==ownToken&&epoch==e&&!paused){candidate=InzwiModel.labels[best];candidateScore=p[best];candidateAccepted=accepted}}
          if(!accepted)continue
          main.post{if(valid()&&!paused&&epoch==e)recognized(best,p[best])}
        }
      }catch(e:Exception){val failedAt=stage;main.post{if(valid())fail(failedAt,e)}}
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
  private fun finish(s:String){running=false;paused=true;synchronized(gate){if(ownToken==token&&token.isNotEmpty()){state=s;audioStage="stopped";stopping=true;token=""}};stopSelf()}
  override fun onDestroy(){running=false;paused=true;main.removeCallbacksAndMessages(null);try{recorder?.stop()}catch(_:Exception){};try{tts?.stop();tts?.shutdown()}catch(_:Exception){};try{tone?.stopTone();tone?.release()}catch(_:Exception){};try{if(wake?.isHeld==true)wake?.release()}catch(_:Exception){};synchronized(gate){if(ownToken==token&&token.isNotEmpty()){state="stopped";audioStage="stopped";token=""};stopping=false};stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy()}
}

