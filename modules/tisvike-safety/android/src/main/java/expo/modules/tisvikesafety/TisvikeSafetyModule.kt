package expo.modules.tisvikesafety

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.telecom.TelecomManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray

/** Android-only personal safety bridge. No automatic actions without explicit saved opt-in. */
class TisvikeSafetyModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TisvikeSafety")
    Function("configureShakeGate") { mode: Int -> VolumeShakeGate.configure(mode); true }
    Function("shakeArmToken") { VolumeShakeGate.token(1) }
    Function("consumeShakeArm") { token: Int -> VolumeShakeGate.consume(1, token) }
    Function("shakeArmSeconds") { VolumeShakeGate.seconds() }
    Function("clearShakeArm") { VolumeShakeGate.clear(); true }

    AsyncFunction("sendDirectSms") { number: String, text: String ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      SafetyActions.sendSms(context, number, text)
    }
    AsyncFunction("callDirect") { number: String ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      SafetyActions.placeCall(context, number)
    }
    AsyncFunction("speakStayPut") {
      val context = appContext.reactContext ?: error("Android context unavailable")
      val main = Handler(Looper.getMainLooper())
      main.post {
        var voice: TextToSpeech? = null
        voice = TextToSpeech(context.applicationContext) { status ->
          if (status == TextToSpeech.SUCCESS) {
            voice?.language = java.util.Locale.ENGLISH
            voice?.speak("Stay where you are.", TextToSpeech.QUEUE_FLUSH, null, "tisvike-stay-put")
            main.postDelayed({ voice?.stop(); voice?.shutdown() }, 4500)
          } else voice?.shutdown()
        }
      }
      "voice_requested"
    }
    AsyncFunction("startLockMonitoring") { numbers: List<String>, sms: Boolean, calls: Boolean, shake: Boolean, fall: Boolean, sensitivity: String, testOnly: Boolean ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val valid = numbers.mapNotNull { SafetyActions.sanitize(it) }.distinct().take(10)
      if (!testOnly && valid.isEmpty()) throw IllegalStateException("Save a consenting trusted emergency contact first")
      if (!testOnly && (!sms || !calls)) throw IllegalStateException("Live lock-screen mode requires both SMS and calling approval")
      if (!shake && !fall) throw IllegalStateException("Enable shake or fall detection first")
      if (!testOnly && context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic SMS")
      if (!testOnly && context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic calls")
      val gps = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
      if (!gps) throw SecurityException("Allow location in Android settings to start lock-screen monitoring")
      val prefs = context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      prefs.edit().putString("numbers", JSONArray(valid).toString()).putBoolean("sms", sms).putBoolean("calls", calls)
        .putBoolean("shake", shake).putBoolean("fall", fall)
        .putBoolean("gentle", sensitivity != "standard").putBoolean("testOnly", testOnly).putBoolean("armed", true).apply()
      VolumeShakeGate.configure(0)
      val intent = Intent(context, SafetyMonitorService::class.java).setAction(SafetyMonitorService.ACTION_START)
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
      "monitor_requested"
    }
    AsyncFunction("stopLockMonitoring") {
      val context = appContext.reactContext ?: error("Android context unavailable")
      context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE).edit().putBoolean("armed", false).apply()
      VolumeShakeGate.disableNative()
      context.stopService(Intent(context, SafetyMonitorService::class.java))
      "monitor_stop_requested"
    }
    AsyncFunction("updateLockContacts") { numbers: List<String> ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val valid = numbers.mapNotNull { SafetyActions.sanitize(it) }.distinct().take(10)
      context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE).edit()
        .putString("numbers", JSONArray(valid).toString()).apply()
      valid.size
    }
    AsyncFunction("getLockMonitorStatus") {
      val context = appContext.reactContext ?: error("Android context unavailable")
      val prefs = context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      val lastBeat = prefs.getLong("heartbeat", 0L)
      val running = prefs.getBoolean("armed", false) && lastBeat > 0 && System.currentTimeMillis() - lastBeat < 12000
      mapOf("active" to running, "lastEvent" to (prefs.getString("lastEvent", "") ?: ""),
        "checking" to (running && prefs.getBoolean("checking", false)), "testOnly" to prefs.getBoolean("testOnly", false))
    }
  }
}
