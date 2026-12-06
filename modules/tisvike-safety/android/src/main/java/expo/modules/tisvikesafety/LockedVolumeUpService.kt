package expo.modules.tisvikesafety

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent

/** User-enabled key observation only. No window content, key logging, or event consumption. */
class LockedVolumeUpService : AccessibilityService() {
  // TISVIKE_VOLUME_HOLD_700_V1
  private val hold = VolumeHoldPolicy()
  private val prefs by lazy { getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE) }
  private fun eligible(): Boolean {
    val now = SystemClock.elapsedRealtime()
    val beat = prefs.getLong("heartbeat", 0L)
    val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    // TISVIKE_BACKGROUND_VOLUME_UP_V1
    return (keyguard.isKeyguardLocked || !power.isInteractive || prefs.getBoolean("backgroundVolumeUp", false)) &&
      audio.mode != AudioManager.MODE_IN_CALL && audio.mode != AudioManager.MODE_IN_COMMUNICATION &&
      prefs.getBoolean("armed", false) && prefs.getBoolean("shake", false) &&
      !prefs.getBoolean("checking", false) && beat > 0L && now - beat in 0L..11999L
  }
  override fun onAccessibilityEvent(event: AccessibilityEvent?) { /* No event content used. */ }
  override fun onInterrupt() { hold.reset() }
  override fun onDestroy() { hold.reset(); super.onDestroy() }
  override fun onKeyEvent(event: KeyEvent): Boolean {
    if (event.keyCode != KeyEvent.KEYCODE_VOLUME_UP) return false
    val testOnly = prefs.getBoolean("testOnly", false)
    val allowed = eligible() && !VolumeCallGate.canArm()
    if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
      hold.down(event.downTime, allowed && !event.isCanceled, testOnly)
    } else if (event.action == KeyEvent.ACTION_UP ||
               (event.action == KeyEvent.ACTION_DOWN && event.repeatCount > 0)) {
      // A repeat at/after 700ms proves the hold is continuing. If Android supplies
      // no repeats, use a matching release as fallback. Never arm on an orphan event.
      val confirmed = hold.observe(event.downTime, event.eventTime,
        event.action == KeyEvent.ACTION_UP, event.isCanceled, allowed, testOnly)
      if (confirmed && VolumeShakeGate.armVolumePress(event.downTime, true)) {
        val locked = (getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked ||
          !(getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive
        prefs.edit().putString("lastEvent", if (locked) "Locked Volume UP armed for 20 seconds" else "Background Volume UP armed for 20 seconds").apply()
        try {
          val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
          if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(120L, VibrationEffect.DEFAULT_AMPLITUDE))
          else v.vibrate(120L)
        } catch (_: Exception) { }
      }
    }
    return false // Never consume volume keys or interfere with other apps.
  }
}
