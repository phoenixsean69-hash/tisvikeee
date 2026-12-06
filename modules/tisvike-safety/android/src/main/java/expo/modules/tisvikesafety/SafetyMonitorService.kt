package expo.modules.tisvikesafety

import android.Manifest
import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.MediaPlayer
import android.os.*
import android.net.Uri
import org.json.JSONArray
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * User-armed, visible foreground monitor. Can continue across SCREEN_OFF, not force-stop/reboot.
 * Uses a partial wake lock (battery cost), a persistent notification, and a cancel action.
 * Shake/fall are heuristics. No detection or telecom delivery guarantee is implied.
 */
class SafetyMonitorService : Service(), SensorEventListener, LocationListener {
  companion object {
    // SAFETY_VOICE_CHECK_V1
    @Volatile var voiceTranscript = ""
      private set
    const val PREFS = "tisvike_native_safety_v34"
    const val ACTION_START = "expo.modules.tisvikesafety.START"
    const val ACTION_CANCEL = "expo.modules.tisvikesafety.CANCEL"
    const val ACTION_STOP = "expo.modules.tisvikesafety.STOP"
    private const val MONITOR_ID = 8421
    private const val ALERT_ID = 8422
    private const val MONITOR_CHANNEL = "tisvike_active_monitor"
    private const val ALERT_CHANNEL = "tisvike_safety_check"
    private const val GRAVITY = 9.80665f
  }
  private val handler = Handler(Looper.getMainLooper())
  private val prefs by lazy { getSharedPreferences(PREFS, Context.MODE_PRIVATE) }
  private val notificationManager by lazy { getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager }
  private val sensors by lazy { getSystemService(Context.SENSOR_SERVICE) as SensorManager }
  private val locations by lazy { getSystemService(Context.LOCATION_SERVICE) as LocationManager }
  private var wakeLock: PowerManager.WakeLock? = null
  private var listening = false
  private var pending = false
  private var netCoreEvent: Incident? = null
  private var voice: MediaPlayer? = null
  private var speech: SafetyVoiceCheck? = null
  private var voiceEpoch = 0L
  private var voiceDeadline = 0L
  private fun voiceEnabled() = prefs.getBoolean("voiceCheck", false)
  private fun stopSpeech() { voiceEpoch++; speech?.close(); speech = null }
  private fun beginVoiceResponse(epoch: Long) {
    if (!pending || epoch != voiceEpoch || !voiceEnabled() || SystemClock.elapsedRealtime() >= voiceDeadline) return
    val checker = SafetyVoiceCheck(this, { texts, scores ->
      if (pending && epoch == voiceEpoch && SystemClock.elapsedRealtime() < voiceDeadline) {
        if (prefs.getBoolean("testOnly", false)) voiceTranscript = texts.firstOrNull()?.take(120).orEmpty()
        if (SafetyVoicePolicy.accepts(texts, scores)) cancelCheck("Voice response accepted; emergency actions cancelled")
        else prefs.edit().putString("lastEvent", "Voice response not accepted; safety countdown continues").apply()
      }
    }, { message -> if (pending && epoch == voiceEpoch) prefs.edit().putString("lastEvent", message).apply() })
    speech = checker
    checker.start()
  }
  private var mostRecentLocation: Location? = null
  private val gravity = FloatArray(3)
  private val previous = FloatArray(3)
  private var initialized = false
  private var lastMagnitude = 1f
  private var shakeCount = 0
  private var previousShakeToken = 0
  private var axisOfShake = -1
  private var signOfShake = 0
  private var firstShakeAt = 0L
  private var lastShakeAt = 0L
  private var lastFiredAt = -60000L
  private var fallPhase = 0
  private var phaseAt = 0L
  private var lowSince = 0L
  private var stillSince = 0L
  private var alarmReason = "Possible emergency"
  private fun cancellationAvailable(): Boolean {
    if (Build.VERSION.SDK_INT >= 24 && !notificationManager.areNotificationsEnabled()) return false
    return Build.VERSION.SDK_INT < 26 || (notificationManager.getNotificationChannel(ALERT_CHANNEL)?.importance ?: 0) > NotificationManager.IMPORTANCE_NONE
  }
  private val heartbeat = object : Runnable {
    override fun run() {
      if (listening) {
        if (!prefs.getBoolean("armed", false) || !cancellationAvailable()) {
          prefs.edit().putBoolean("armed", false).putString("lastEvent", "Monitoring stopped: cancellation notification unavailable or monitor disarmed").apply()
          stopSelf(); return
        }
        prefs.edit().putLong("heartbeat", android.os.SystemClock.elapsedRealtime()).apply()
        handler.postDelayed(this, 4000L)
      }
    }
  }
  private val timeout = Runnable { if (pending) sendThenCall() }

  override fun onBind(intent: Intent?): IBinder? = null
  override fun onCreate() {
    super.onCreate()
    if (Build.VERSION.SDK_INT >= 26) {
      val monitor = NotificationChannel(MONITOR_CHANNEL, "Tisvike safety monitor", NotificationManager.IMPORTANCE_LOW)
      monitor.description = "Visible while you choose to keep safety motion monitoring armed"
      monitor.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      val alert = NotificationChannel(ALERT_CHANNEL, "Tisvike safety checks", NotificationManager.IMPORTANCE_HIGH)
      alert.description = "Shows the safety countdown and the I'm OK action on the lock screen"
      alert.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      notificationManager.createNotificationChannel(monitor)
      notificationManager.createNotificationChannel(alert)
    }
  }
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> { prefs.edit().putBoolean("armed",false).commit(); cancelCheck(); stopSelf(); return START_NOT_STICKY }
      ACTION_CANCEL -> {
        // TISVIKE_LOCK_CHECK_V1 - an old notification must never cancel a new incident.
        LockCheckSession.cancel(intent?.getStringExtra("lockCheckToken"), SystemClock.elapsedRealtime())
        if (!listening) stopSelf()
        return START_NOT_STICKY
      }
      ACTION_START -> {
        if (!prefs.getBoolean("armed", false)) { stopSelf(); return START_NOT_STICKY }
        try {
          check(cancellationAvailable()) { "Enable safety check notifications before monitoring" }
          voiceTranscript = ""
          if (Build.VERSION.SDK_INT >= 30 && voiceEnabled()) {
            val types = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or
              (if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0)
            startForeground(MONITOR_ID, monitorNotification(), types)
          } else if (Build.VERSION.SDK_INT >= 34) {
            startForeground(MONITOR_ID, monitorNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
          } else startForeground(MONITOR_ID, monitorNotification())
          beginListening()
        } catch (e: Exception) {
          prefs.edit().putString("lastEvent", "Monitoring could not start: ${e.javaClass.simpleName}: ${e.message}")
            .putBoolean("armed", false).apply()
          stopSelf()
        }
      }
    }
    return START_NOT_STICKY
  }
  private fun actionIntent(action: String, id: Int): PendingIntent = PendingIntent.getService(
    this, id, Intent(this, SafetyMonitorService::class.java).setAction(action),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )
  private fun notificationBuilder(channel: String): Notification.Builder =
    if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
  private fun monitorNotification(): Notification = notificationBuilder(MONITOR_CHANNEL)
    .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(if (prefs.getBoolean("testOnly", false)) "Tisvike TEST monitoring ON" else "Tisvike safety monitoring ON")
    .setContentText(if (prefs.getBoolean("testOnly", false)) "TEST ONLY: no messages or calls. Tap Stop to end." else "Fall monitoring if enabled. Shake requires a recent volume hold. Tap Stop to end.")
    .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true)
    .addAction(Notification.Action.Builder(null, "Stop monitoring", actionIntent(ACTION_STOP, 11)).build())
    .build()
  private fun alertNotification(check: LockCheckSession.Check, allowFullScreen: Boolean = true): Notification {
    val open = PendingIntent.getActivity(this, 13, Intent(this, SafetyCheckActivity::class.java)
      .setData(Uri.parse("tisvike://safety-check/" + check.token))
      .putExtra("lockCheckToken", check.token)
      .putExtra("awakeSafetyModal", !(getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked &&
        (getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
    val cancel = PendingIntent.getService(this, 12, Intent(this, SafetyMonitorService::class.java)
      .setAction(ACTION_CANCEL).setData(Uri.parse("tisvike://safety-cancel/" + check.token))
      .putExtra("lockCheckToken", check.token), PendingIntent.FLAG_IMMUTABLE)
    val action = Notification.Action.Builder(null, "I AM OK - CANCEL", cancel)
    if (Build.VERSION.SDK_INT >= 31) action.setAuthenticationRequired(false)
    val builder = notificationBuilder(ALERT_CHANNEL)
    .setSmallIcon(android.R.drawable.ic_dialog_alert).setContentTitle("Tisvike: Are you OK?")
    .setContentText(if (prefs.getBoolean("testOnly", false)) "$alarmReason TEST. No SMS or calls will be made." else "$alarmReason. " + (if (voiceEnabled()) "Say I am OK after the prompt, or tap I AM OK. " else "Tap I AM OK. ") + "15 seconds to cancel SMS and call.")
    .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_ALARM)
    .setPriority(Notification.PRIORITY_HIGH)
    .addAction(action.build()).setContentIntent(open)
    .setAutoCancel(false)
    // Android retains final control over full-screen notification presentation.
    val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    if (allowFullScreen && (keyguard.isKeyguardLocked || !power.isInteractive) &&
        (Build.VERSION.SDK_INT < 34 || notificationManager.canUseFullScreenIntent())) {
      builder.setFullScreenIntent(open, true)
    }
    return builder.build()
  }
  private fun beginListening() {
    if (listening) return
    listening = true
    try {
      val power = getSystemService(Context.POWER_SERVICE) as PowerManager
      // Necessary on devices whose accelerometer events don't wake the app on screen off.
      // Holding this while armed consumes extra battery and is explicitly disclosed in UI.
      wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Tisvike:SafetyMotion").apply { acquire() }
    } catch (_: Exception) { }
    val acc = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    if (acc == null || !sensors.registerListener(this, acc, SensorManager.SENSOR_DELAY_GAME)) {
      prefs.edit().putString("lastEvent", "Accelerometer unavailable; monitoring stopped").apply()
      stopSelf(); return
    }
    try {
      if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
        listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER).forEach { provider ->
          try { if (locations.isProviderEnabled(provider)) locations.requestLocationUpdates(provider, 15000L, 30f, this) }
          catch (_: Exception) { }
        }
      }
    } catch (_: Exception) { }
    handler.removeCallbacks(heartbeat)
    handler.post(heartbeat)
    prefs.edit().putString("lastEvent", "Lock-screen monitor started; no emergency contacts alerted").apply()
  }
  override fun onLocationChanged(location: Location) { mostRecentLocation = location }
  private fun bestLocation(): Location? {
    val candidates = mutableListOf<Location>()
    mostRecentLocation?.let { candidates.add(it) }
    if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
      checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
      for (p in listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER)) {
        try { locations.getLastKnownLocation(p)?.let { candidates.add(it) } } catch (_: Exception) { }
      }
    }
    // Never treat an hours-old position as an exact current SOS pickup point.
    return candidates.filter { val age = System.currentTimeMillis() - it.time; age >= 0L && age <= 60000L }.maxByOrNull { it.time }
  }
  private fun beginCheck(reason: String) {
    if (pending || !prefs.getBoolean("armed", false)) return
    if (!cancellationAvailable()) { prefs.edit().putBoolean("armed",false).apply(); stopSelf(); return }
    netCoreEvent = if (prefs.getBoolean("testOnly",false)) null else NetCoreJournal.event("native_motion").also { NetCoreJournal.begin(this,it) }
    pending = true
    alarmReason = reason
    prefs.edit().putBoolean("checking", true).putString("lastEvent", "$reason check: waiting 15 seconds").apply()
    stopSpeech()
    voiceTranscript = ""
    val epoch = voiceEpoch
    voiceDeadline = SystemClock.elapsedRealtime() + 15000L
    try {
      voice = MediaPlayer.create(this, R.raw.safety_confirm)?.apply {
        isLooping = !voiceEnabled()
        if (voiceEnabled()) setOnCompletionListener {
          stopVoice()
          handler.postDelayed({ beginVoiceResponse(epoch) }, 400L)
        }
        start()
      }
      if (voice == null && voiceEnabled()) prefs.edit().putString("lastEvent", "Prompt unavailable; use the I AM OK button").apply()
    } catch (_: Exception) { prefs.edit().putString("lastEvent", "Prompt unavailable; use the I AM OK button").apply() }
    try { (getSystemService(Context.VIBRATOR_SERVICE) as android.os.Vibrator).vibrate(600L) } catch (_: Exception) { }
    val check = LockCheckSession.open(SystemClock.elapsedRealtime(), prefs.getBoolean("testOnly", false)) {
      if (pending) cancelCheck()
    }
    handler.removeCallbacks(timeout)
    handler.postDelayed(timeout, 15000L)
    // The existing timer remains authoritative; presentation failures must not crash the service.
    try { notificationManager.notify(ALERT_ID, alertNotification(check)) } catch (_: Exception) {
      try { notificationManager.notify(ALERT_ID, alertNotification(check, false)) } catch (_: Exception) {
        cancelCheck()
        prefs.edit().putBoolean("armed", false).putString("lastEvent", "Safety notification failed; monitoring stopped. Use manual SOS.").apply()
        stopSelf()
      }
    }
    // TISVIKE_AWAKE_SAFETY_MODAL_V1: only a genuine pending native check may open the modal.
    if (pending) showAwakeSafetyModal(check)
  }
  private fun showAwakeSafetyModal(check: LockCheckSession.Check) {
    if (!pending || LockCheckSession.current(check.token, SystemClock.elapsedRealtime()) == null) return
    val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    if (keyguard.isKeyguardLocked || !power.isInteractive) return // Existing lock/sleep path.
    try {
      val modal = Intent(this, SafetyCheckActivity::class.java)
        .setData(Uri.parse("tisvike://safety-check/" + check.token))
        .putExtra("lockCheckToken", check.token)
        .putExtra("awakeSafetyModal", true)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      startActivity(modal)
      // Android may deny background launches silently. Notification remains actionable.
    } catch (e: Exception) {
      android.util.Log.w("TisvikeSafety", "Awake modal launch unavailable; use safety notification", e)
    }
  }
  private fun cancelCheck(message: String = "I AM OK pressed; emergency actions cancelled") {
    LockCheckSession.clear()
    stopSpeech()
    netCoreEvent?.let { NetCoreJournal.cancel(this,it) }; netCoreEvent = null
    pending = false
    handler.removeCallbacks(timeout)
    stopVoice()
    prefs.edit().putBoolean("checking", false).putString("lastEvent", message).apply()
    notificationManager.cancel(ALERT_ID)
  }
  private fun stopVoice() {
    try { voice?.stop() } catch (_: Exception) { }
    try { voice?.release() } catch (_: Exception) { }
    voice = null
  }
  private fun contactNumbers(): List<String> = try {
    val arr = JSONArray(prefs.getString("numbers", "[]"))
    (0 until arr.length()).mapNotNull { SafetyActions.sanitize(arr.getString(it)) }.distinct().take(10)
  } catch (_: Exception) { emptyList() }
  private fun sendThenCall() {
    if (!pending) return
    LockCheckSession.clear()
    if (!prefs.getBoolean("armed",false) || !cancellationAvailable()) { cancelCheck(); stopSelf(); return }
    pending = false
    stopSpeech()
    prefs.edit().putBoolean("checking", false).apply()
    handler.removeCallbacks(timeout)
    stopVoice()
    notificationManager.cancel(ALERT_ID)
    if (prefs.getBoolean("testOnly", false)) {
      netCoreEvent?.let { NetCoreJournal.cancel(this,it) }; netCoreEvent = null
      prefs.edit().putString("lastEvent", "LOCK TEST complete: $alarmReason; no SMS or calls were made").apply()
      notificationManager.notify(ALERT_ID, notificationBuilder(ALERT_CHANNEL)
        .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Lock-screen motion test finished")
        .setContentText("No SMS or calls were made.").setAutoCancel(true).build())
      return
    }
    val numbers = contactNumbers()
    val loc = bestLocation()
    val where = if (loc != null) {
      val pair = String.format(java.util.Locale.US, "%.6f, %.6f", loc.latitude, loc.longitude)
      val age = ((System.currentTimeMillis()-loc.time).coerceAtLeast(0L))/1000L
      val freshness = if (age <= 30L) "Recent GPS fix" else "Last known GPS fix"
      val accuracy = if (loc.hasAccuracy()) "${loc.accuracy.toInt()}m" else "unknown"
      val recorded = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'",java.util.Locale.US).apply { timeZone=java.util.TimeZone.getTimeZone("UTC") }.format(java.util.Date(loc.time))
      "Please come pick me up. $freshness: $pair. https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}. Recorded: $recorded; age: ${age}s; accuracy: $accuracy. - Tisvike SOS"
    } else LockedSafetyLocation.message(prefs.getString("fallbackVenue", null)) ?: "Please come pick me up, I'm at an unknown location (GPS unavailable). Please call me now. - Tisvike SOS" // LOCKED_SAFETY_LOCATION_V1
    val event = netCoreEvent
    netCoreEvent = null
    val sms = prefs.getBoolean("sms",false); val calls = prefs.getBoolean("calls",false)
    val outcome = if(event != null && numbers.isNotEmpty() && (sms || calls)) NetCoreJournal.dispatch(this,event,numbers,where,sms,calls) {
      prefs.getBoolean("armed",false) && !prefs.getBoolean("testOnly",false) && cancellationAvailable() &&
        contactNumbers()==numbers && prefs.getBoolean("sms",false)==sms && prefs.getBoolean("calls",false)==calls
    } else null
    if(outcome==null && event!=null) NetCoreJournal.interrupt(this,event)
    val queued = outcome?.submitted?.size ?: 0
    val calling = if(outcome?.callIndex!=null) "call requested" else if(calls) "not confirmed; review" else "not requested"
    val failureDetails = outcome?.smsErrors?.values?.distinct()?.joinToString("; ").orEmpty()
    val callDetail = outcome?.callError.orEmpty()
    val status = "SMS requests: $queued; $calling. Incident: ${outcome?.state ?: "review_required"}. SMS failures: ${outcome?.failed?.size ?: 0}." +
      (if(failureDetails.isNotBlank()) " SMS: $failureDetails." else "") + (if(callDetail.isNotBlank()) " Call: $callDetail." else "") +
      if(outcome?.journalDegraded==true) " Journal unavailable; history may be incomplete." else ""
    prefs.edit().putString("lastEvent", status).apply()
    val update = notificationBuilder(ALERT_CHANNEL)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("Tisvike SOS actions attempted")
      .setContentText("SMS requests: $queued; call: $calling. Check recipient phones.")
      .setStyle(Notification.BigTextStyle().bigText(status))
      .setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true).build()
    notificationManager.notify(ALERT_ID, update)
  }
  override fun onSensorChanged(event: SensorEvent) {
    if (!listening || pending || event.sensor.type != Sensor.TYPE_ACCELEROMETER) return
    val at = SystemClock.uptimeMillis()
    if (at - lastFiredAt < 30000L) return
    val values = FloatArray(3) { event.values[it] / GRAVITY }
    val g = sqrt(values.sumOf { (it * it).toDouble() }).toFloat()
    val magnitudeJerk = abs(g - lastMagnitude)
    lastMagnitude = g
    if (!initialized) {
      for (i in 0..2) { gravity[i] = values[i]; previous[i] = values[i] }
      initialized = true
    }
    val displacement = FloatArray(3)
    var jerk2 = 0f
    for (i in 0..2) {
      gravity[i] += 0.12f * (values[i] - gravity[i])
      displacement[i] = values[i] - gravity[i]
      val d = values[i] - previous[i]
      jerk2 += d * d
      previous[i] = values[i]
    }
    val jerk = sqrt(jerk2)
    val token = VolumeShakeGate.token(2)
    if (token == 0 || token != previousShakeToken) resetShake()
    previousShakeToken = token
    if (token != 0 && prefs.getBoolean("shake", true)) {
      // TISVIKE_FAST_GENTLE_SHAKE_V1
      val gentle = prefs.getBoolean("gentle", true)
      if (firstShakeAt > 0 && at - firstShakeAt > (if (gentle) 5000L else 4000L)) resetShake()
      var axis = 0
      for (i in 1..2) if (abs(displacement[i]) > abs(displacement[axis])) axis = i
      if (gentle && shakeCount > 0) axis = axisOfShake
      val sign = if (displacement[axis] > 0) 1 else -1
      if ((lastShakeAt == 0L || at - lastShakeAt >= (if (gentle) 180L else 245L)) &&
        abs(displacement[axis]) >= (if (gentle) .22f else .62f) &&
        jerk >= (if (gentle) .08f else .23f)) {
        if (shakeCount == 0) {
          shakeCount = 1; axisOfShake = axis; signOfShake = sign; firstShakeAt = at; lastShakeAt = at
        } else if (axis == axisOfShake && sign != signOfShake) {
          shakeCount++; signOfShake = sign; lastShakeAt = at
        }
        if (shakeCount >= 3) {
          resetShake()
          if (VolumeShakeGate.consume(2, token)) { lastFiredAt = at; resetFall(); beginCheck("Triple shake"); return }
        }
      }
    }
    if (prefs.getBoolean("fall", true)) {
      if (fallPhase == 0) {
        if (g < .4f) {
          if (lowSince == 0L) lowSince = at
          if (at - lowSince >= 120L) { fallPhase = 1; phaseAt = at }
        } else lowSince = 0
      } else if (fallPhase == 1) {
        if (at - phaseAt > 1600L) resetFall()
        else if (g > 2.7f) { fallPhase = 2; phaseAt = at; stillSince = 0 }
      } else if (fallPhase == 2) {
        if (at - phaseAt > 7000L) resetFall()
        else if (g >= .83f && g <= 1.18f && magnitudeJerk < .16f) {
          if (stillSince == 0L) stillSince = at
          if (at - stillSince >= 3000L) {
            lastFiredAt = at; resetShake(); resetFall(); beginCheck("Possible fall"); return
          }
        } else stillSince = 0
      }
    }
  }
  private fun resetShake() { shakeCount = 0; axisOfShake = -1; signOfShake = 0; firstShakeAt = 0; lastShakeAt = 0 }
  private fun resetFall() { fallPhase = 0; phaseAt = 0; lowSince = 0; stillSince = 0 }
  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
  override fun onDestroy() {
    LockCheckSession.clear()
    netCoreEvent?.let { NetCoreJournal.interrupt(this,it) }; netCoreEvent = null
    listening = false
    stopSpeech()
    voiceTranscript = ""
    VolumeShakeGate.disableNative()
    handler.removeCallbacks(heartbeat)
    handler.removeCallbacks(timeout)
    sensors.unregisterListener(this)
    try { locations.removeUpdates(this) } catch (_: Exception) { }
    if (wakeLock?.isHeld == true) wakeLock?.release()
    wakeLock = null
    stopVoice()
    notificationManager.cancel(ALERT_ID)
    prefs.edit().putBoolean("armed", false).putBoolean("checking", false).putLong("heartbeat", 0L).remove("fallbackVenue").apply()
    super.onDestroy()
  }
}
