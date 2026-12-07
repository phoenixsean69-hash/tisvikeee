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
    // TISVIKE_OFFLINE_JOURNEY_V1 - independent SMS journey sharing
    AsyncFunction("startSmsJourney") { phone:String ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      val activity=appContext.currentActivity ?: error("Open Tisvike first")
      check(!activity.isFinishing && activity.hasWindowFocus()) { "Start sharing while Tisvike is visible" }
      SmsJourneyService.launch(context,phone)
    }
    Function("stopSmsJourney") { id:String -> SmsJourneyService.stop(id) }
    Function("smsJourneyStatus") { id:String -> SmsJourneyService.status(id) }
    // TISVIKE_SMS_FIRST_V1 - isolated driver inbox, no SOS modifications.
    Function("newPickupRequestId") { PickupInbox.newId() }
    Function("configurePickupInbox") { owner:String, enabled:Boolean ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      PickupInbox.configure(c,owner,enabled)
    }
    Function("clearOtherPickupInbox") { owner:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      PickupInbox.clearOther(c,owner)
    }
    Function("pickupInbox") { owner:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      PickupInbox.snapshot(c,owner)
    }
    Function("markPickup") { owner:String, id:String, state:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      PickupInbox.mark(c,owner,id,state)
    }
    Function("importPickupSms") { owner:String, sender:String, body:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      PickupInbox.manual(c,owner,sender,body)
    }
    // TISVIKE_P05C_SCHEDULED_SMS
    Function("configureScheduledSmsInbox") { owner:String, role:String, enabled:Boolean ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      ScheduledSmsInbox.configure(c,owner,role,enabled)
    }
    Function("clearOtherScheduledSmsInbox") { owner:String, role:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      ScheduledSmsInbox.clearOther(c,owner,role)
    }
    Function("scheduledSmsInbox") { owner:String, role:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      ScheduledSmsInbox.snapshot(c,owner,role)
    }
    // TISVIKE_P05E_REMINDERS
    Function("bindScheduledReminders") { owner:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      ScheduledReminders.bind(c,owner)
    }
    Function("replaceScheduledReminders") { owner:String, rows:String ->
      val c=appContext.reactContext ?: error("Android context unavailable")
      ScheduledReminders.replace(c,owner,rows)
    }
    // TISVIKE_COMBINED_RELEASE_V2 - independent journey service and navigation voice
    AsyncFunction("startJourneyTracking") { base: String, owner: String, expires: Double ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val activity = appContext.currentActivity ?: error("Open Tisvike first")
      check(!activity.isFinishing && activity.hasWindowFocus()) { "Start sharing while Tisvike is visible" }
      check(expires.isFinite()) { "Invalid session expiry" }
      JourneyLocationService.launch(context,base,owner,expires.toLong())
    }
    Function("stopJourneyTracking") { owner: String -> JourneyLocationService.stop(owner) }
    Function("journeyTrackingStatus") { owner: String -> JourneyLocationService.snapshot(owner) }
    Function("speakWaysInstruction") { text: String ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      WaysVoice.speak(context,text)
    }
    Function("stopWaysVoice") { WaysVoice.stop(); true }
    // TISVIKE_BACKGROUND_VOLUME_UP_V1
    Function("backgroundVolumeUpEnabled") {
      val context = appContext.reactContext ?: error("Android context unavailable")
      context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE).getBoolean("backgroundVolumeUp", false)
    }
    Function("setBackgroundVolumeUpEnabled") { enabled: Boolean ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val prefs = context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      check(prefs.edit().putBoolean("backgroundVolumeUp", enabled).commit()) { "Could not save background shortcut preference" }
      if (!enabled) VolumeShakeGate.clear()
      enabled
    }
    // INZWI_V1_NATIVE_TEST: test-only, no SMS, GPS, network or bookings.
    AsyncFunction("startInzwi") { owner: String ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val activity = appContext.currentActivity ?: error("Open Tisvike first")
      check(!activity.isFinishing && activity.hasWindowFocus()) { "Start Inzwi while Tisvike is visible" }
      check(!PersonalLockedService.active() && !PersonalVoiceAndroid.isBusy()) { "Stop personal Inzwi first" }
      InzwiService.arm(context,owner)
    }
    // INZWI_V2_PERSONAL_FOREGROUND
    AsyncFunction("personalVoiceInfo") { owner: String ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      PersonalVoiceAndroid.info(context,owner)
    }
    AsyncFunction("capturePersonalVoice") { owner: String, label: Int, inspect: Boolean ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      val activity=appContext.currentActivity ?: error("Open Tisvike first")
      PersonalVoiceAndroid.capture(context,activity,owner,label,inspect)
    }
    // INZWI_V2_PERSONAL_STREAM
    AsyncFunction("startPersonalVoiceStream") { owner: String ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      val activity=appContext.currentActivity ?: error("Open Tisvike first")
      PersonalVoiceAndroid.startStream(context,activity,owner)
    }
    Function("personalVoiceStreamStatus") { owner: String -> PersonalVoiceAndroid.streamStatus(owner) }
    Function("cancelPersonalVoice") { PersonalLockedService.stop(); PersonalVoiceAndroid.cancel(); true }
    AsyncFunction("deletePersonalVoice") { owner: String ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      PersonalVoiceAndroid.delete(context,owner)
    }
    // INZWI_V2_PERSONAL_LOCKED
    Function("cancelForegroundPersonalVoice") { PersonalVoiceAndroid.cancelForeground(); true }
    AsyncFunction("startLockedPersonalVoice") { owner: String ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      val activity=appContext.currentActivity ?: error("Open Tisvike first")
      check(!activity.isFinishing && !activity.isDestroyed && activity.hasWindowFocus()) { "Start listening while Tisvike is visible" }
      PersonalLockedService.launch(context,owner)
    }
    Function("lockedPersonalVoiceStatus") { owner: String -> PersonalLockedService.snapshot(owner) }
    Function("stopInzwi") { val context=appContext.reactContext ?: error("Android context unavailable"); InzwiService.disarm(context); true }
    Function("inzwiStatus") { owner: String -> InzwiService.snapshot(owner) }
    Function("armVolumeCall") { number: String, testOnly: Boolean ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      VolumeCallGate.arm(context, number, testOnly)
    }
    Function("cancelVolumeCall") { VolumeCallGate.disarm(); true }
    Function("volumeCallStatus") { VolumeCallGate.status() }
    Function("configureShakeGate") { mode: Int -> VolumeShakeGate.configure(mode); true }
    Function("shakeArmToken") { VolumeShakeGate.token(1) }
    Function("consumeShakeArm") { token: Int -> VolumeShakeGate.consume(1, token) }
    Function("shakeArmSeconds") { VolumeShakeGate.seconds() }
    Function("clearShakeArm") { VolumeShakeGate.clear(); true }

    AsyncFunction("netCoreSnapshot") { val context=appContext.reactContext ?: error("Android context unavailable"); NetCoreJournal.snapshot(context) }
    AsyncFunction("netCoreNetwork") { val context=appContext.reactContext ?: error("Android context unavailable"); NetCoreJournal.network(context) }
    AsyncFunction("dispatchEmergency") { numbers: List<String>, text: String, sms: Boolean, calls: Boolean ->
      val context=appContext.reactContext ?: error("Android context unavailable")
      val valid=numbers.map { SafetyActions.sanitize(it) ?: error("Invalid trusted contact") }
      require(valid.size in 1..10 && valid.distinct().size==valid.size && (sms || calls) && text.isNotBlank())
      val event=NetCoreJournal.event("manual_sos")
      val result=NetCoreJournal.dispatch(context,event,valid,text,sms,calls) { true }
      mapOf("id" to event.id,"state" to result.state,"submitted" to result.submitted,"failed" to result.failed,"callIndex" to (result.callIndex ?: -1),"callFailed" to result.callFailed,"journalDegraded" to result.journalDegraded,"smsErrors" to result.smsErrors,"callError" to (result.callError ?: ""))
    }
    AsyncFunction("smsReceiptSnapshot") { val context = appContext.reactContext ?: error("Android context unavailable"); SmsReceipts.snapshot(context) }
    AsyncFunction("getSmsVoiceFeedback") { val context = appContext.reactContext ?: error("Android context unavailable"); context.getSharedPreferences("tisvike_voice_feedback", Context.MODE_PRIVATE).getBoolean("sms_voice", true) }
    AsyncFunction("setSmsVoiceFeedback") { value: Boolean -> val context = appContext.reactContext ?: error("Android context unavailable"); context.getSharedPreferences("tisvike_voice_feedback", Context.MODE_PRIVATE).edit().putBoolean("sms_voice", value).commit() }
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
    // LOCKED_SAFETY_LOCATION_V1
    AsyncFunction("startLockMonitoring") { numbers: List<String>, sms: Boolean, calls: Boolean, shake: Boolean, fall: Boolean, sensitivity: String, testOnly: Boolean ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val valid = numbers.mapNotNull { SafetyActions.sanitize(it) }.distinct().take(10)
      if (!testOnly && valid.isEmpty()) throw IllegalStateException("Save a consenting trusted emergency contact first")
      if (!testOnly && !sms && !calls) throw IllegalStateException("Choose at least one approved emergency action")
      if (!shake && !fall) throw IllegalStateException("Enable shake or fall detection first")
      if (!testOnly && sms && context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic SMS")
      if (!testOnly && calls && context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic calls")
      val gps = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
      if (!gps) throw SecurityException("Allow location in Android settings to start lock-screen monitoring")
      val prefs = context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      prefs.edit().putString("numbers", JSONArray(valid).toString()).putBoolean("sms", sms).putBoolean("calls", calls)
        .putBoolean("shake", shake).putBoolean("fall", fall)
        .putBoolean("gentle", sensitivity != "standard").putBoolean("testOnly", testOnly).remove("fallbackVenue").remove("voiceCheck").putBoolean("armed", true).apply()
      VolumeShakeGate.configure(0)
      val intent = Intent(context, SafetyMonitorService::class.java).setAction(SafetyMonitorService.ACTION_START)
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
      "monitor_requested"
    }
    AsyncFunction("startLockMonitoringVoice") { numbers: List<String>, sms: Boolean, calls: Boolean, shake: Boolean, fall: Boolean, sensitivity: String, testOnly: Boolean, fallbackJson: String ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      // SAFETY_VOICE_CHECK_V1
      check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED) { "Microphone permission required for voice safety check" }
      check(Build.VERSION.SDK_INT >= 31 && android.speech.SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) { "Offline speech recognition unavailable; turn off voice safety check to use button-only monitoring" }
      val activity = appContext.currentActivity ?: error("Open Tisvike first")
      check(!activity.isFinishing && activity.hasWindowFocus()) { "Start voice safety monitoring while Tisvike is visible" }
      check(!context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE).getBoolean("armed",false)) { "Stop the previous monitor first" }
      if (fallbackJson.isNotEmpty()) check(!testOnly && LockedSafetyLocation.parse(fallbackJson)!=null) { "Safety location expired or invalid" }
      InzwiService.disarm(context)
      val valid = numbers.mapNotNull { SafetyActions.sanitize(it) }.distinct().take(10)
      if (!testOnly && valid.isEmpty()) throw IllegalStateException("Save a consenting trusted emergency contact first")
      if (!testOnly && !sms && !calls) throw IllegalStateException("Choose at least one approved emergency action")
      if (!shake && !fall) throw IllegalStateException("Enable shake or fall detection first")
      if (!testOnly && sms && context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic SMS")
      if (!testOnly && calls && context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic calls")
      val gps = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
      if (!gps) throw SecurityException("Allow location in Android settings to start lock-screen monitoring")
      val prefs = context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      prefs.edit().putString("numbers", JSONArray(valid).toString()).putBoolean("sms", sms).putBoolean("calls", calls)
        .putBoolean("shake", shake).putBoolean("fall", fall)
        .putBoolean("gentle", sensitivity != "standard").putBoolean("testOnly", testOnly).putString("fallbackVenue", fallbackJson).putBoolean("voiceCheck", true).putBoolean("armed", true).apply()
      VolumeShakeGate.configure(0)
      val intent = Intent(context, SafetyMonitorService::class.java).setAction(SafetyMonitorService.ACTION_START)
      try { if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent) }
      catch (e: Exception) { prefs.edit().putBoolean("armed",false).remove("voiceCheck").apply(); throw e }
      "monitor_requested"
    }
    AsyncFunction("startLockMonitoringWithFallback") { numbers: List<String>, sms: Boolean, calls: Boolean, shake: Boolean, fall: Boolean, sensitivity: String, fallbackJson: String ->
      val testOnly = false
      val context = appContext.reactContext ?: error("Android context unavailable")
      check(!testOnly && LockedSafetyLocation.parse(fallbackJson)!=null) { "Safety location expired or invalid; select it again" }
      val valid = numbers.mapNotNull { SafetyActions.sanitize(it) }.distinct().take(10)
      if (!testOnly && valid.isEmpty()) throw IllegalStateException("Save a consenting trusted emergency contact first")
      if (!testOnly && !sms && !calls) throw IllegalStateException("Choose at least one approved emergency action")
      if (!shake && !fall) throw IllegalStateException("Enable shake or fall detection first")
      if (!testOnly && sms && context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic SMS")
      if (!testOnly && calls && context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("Android has not allowed automatic calls")
      val gps = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
      if (!gps) throw SecurityException("Allow location in Android settings to start lock-screen monitoring")
      val prefs = context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      prefs.edit().putString("numbers", JSONArray(valid).toString()).putBoolean("sms", sms).putBoolean("calls", calls)
        .putBoolean("shake", shake).putBoolean("fall", fall)
        .putBoolean("gentle", sensitivity != "standard").putBoolean("testOnly", testOnly).putString("fallbackVenue", fallbackJson).remove("voiceCheck").putBoolean("armed", true).apply()
      VolumeShakeGate.configure(0)
      val intent = Intent(context, SafetyMonitorService::class.java).setAction(SafetyMonitorService.ACTION_START)
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
      "monitor_requested"
    }
    AsyncFunction("stopLockMonitoring") {
      val context = appContext.reactContext ?: error("Android context unavailable")
      check(context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE).edit().putBoolean("armed", false).commit()) { "Could not disarm safety monitor" }
      VolumeShakeGate.disableNative()
      context.stopService(Intent(context, SafetyMonitorService::class.java))
      "monitor_stop_requested"
    }
    AsyncFunction("updateLockContacts") { numbers: List<String> ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val valid = numbers.mapNotNull { SafetyActions.sanitize(it) }.distinct().take(10)
      val prefs=context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      check(!prefs.getBoolean("armed",false)) { "Stop native monitoring before editing contacts" }
      check(prefs.edit().putString("numbers", JSONArray(valid).toString()).commit()) { "Contact synchronization failed" }
      valid.size
    }
    AsyncFunction("getLockMonitorStatus") {
      val context = appContext.reactContext ?: error("Android context unavailable")
      val prefs = context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE)
      val lastBeat = prefs.getLong("heartbeat", 0L)
      val age = android.os.SystemClock.elapsedRealtime() - lastBeat
      val running = prefs.getBoolean("armed", false) && lastBeat > 0 && age in 0L..11999L
      mapOf("active" to running, "lastEvent" to (prefs.getString("lastEvent", "") ?: ""),
        "checking" to (running && prefs.getBoolean("checking", false)), "testOnly" to prefs.getBoolean("testOnly", false), "voiceTranscript" to (if (running && prefs.getBoolean("testOnly", false)) SafetyMonitorService.voiceTranscript else ""))
    }
  }
}
