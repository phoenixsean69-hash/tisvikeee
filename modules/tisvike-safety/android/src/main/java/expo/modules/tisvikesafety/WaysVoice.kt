package expo.modules.tisvikesafety
import android.content.Context
import android.media.AudioAttributes
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

/** Short opt-in directions, never cloud TTS. Stop when safety check begins. */
object WaysVoice {
 private val main=Handler(Looper.getMainLooper()); private var engine:TextToSpeech?=null;private var generation=0
 fun stop(){main.post{close()}}
 private fun close(){generation++;try{engine?.stop();engine?.shutdown()}catch(_:Exception){};engine=null}
 fun speak(context:Context,text:String):Boolean {
  if(text.isBlank()||text.length>250||context.getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE).getBoolean("checking",false))return false
  main.post{close();val g=generation;val prefs=context.getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE)
   try{engine=TextToSpeech(context.applicationContext){result->main.post init@{
    val e=engine;if(g==generation&&e!=null){try{if(result!=TextToSpeech.SUCCESS||prefs.getBoolean("checking",false)){close();return@init};val voice=e.voices?.filter{!it.isNetworkConnectionRequired&&it.locale.language=="en"&&"notInstalled" !in it.features.orEmpty()}?.sortedByDescending{it.locale.country=="ZA"}?.firstOrNull();if(voice==null){close();return@init};e.voice=voice;e.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());e.setOnUtteranceProgressListener(object:UtteranceProgressListener(){override fun onStart(id:String?){};override fun onDone(id:String?){main.post{if(g==generation)close()}};override fun onError(id:String?){main.post{if(g==generation)close()}}});if(e.speak(text,TextToSpeech.QUEUE_FLUSH,null,"ways-"+g)==TextToSpeech.ERROR)close()
    }catch(_:Exception){close()}}
   }}}catch(_:Exception){close()}
   val guard=object:Runnable{override fun run(){if(g!=generation)return;if(prefs.getBoolean("checking",false)){close();return};main.postDelayed(this,150L)}};main.post(guard);main.postDelayed({if(g==generation)close()},15000L)
  };return true // Requested, not proof that a voice is installed or audio played.
 }
}
