package expo.modules.tisvikesafety

import android.Manifest
import android.app.KeyguardManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.SystemClock

/** Explicit foreground-only, single-use arm. Separate from VolumeShakeGate; no global interception. */
object VolumeCallGate {
  private var number: String? = null
  private var expires = 0L
  private var test = true
  private var state = "idle"
  @Synchronized fun arm(context: Context, raw: String, testOnly: Boolean): Boolean {
    val sanitized = SafetyActions.sanitize(raw) ?: error("Invalid saved contact")
    check(!context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE).getBoolean("armed", false)) { "Stop lock-screen monitoring before arming volume call" }
    if (!testOnly) check(context.checkSelfPermission(Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED) { "Allow calls first" }
    VolumeShakeGate.clear()
    number = sanitized; test = testOnly; expires = SystemClock.elapsedRealtime() + 30000L; state = "armed"
    return true
  }
  @Synchronized fun canArm(): Boolean {
    if (number != null && SystemClock.elapsedRealtime() >= expires) { number = null; state = "expired" }
    return number != null
  }
  @Synchronized fun disarm() { if (number != null) { number = null; state = "cancelled" } }
  @Synchronized fun status(): String { canArm(); return state }
  @Synchronized fun trigger(context: Context): Boolean {
    if (!canArm()) return false
    val target = number ?: return false
    number = null // Consume before dispatch; key repeats cannot make another call.
    VolumeShakeGate.clear()
    val km = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    if (km.isKeyguardLocked || context.getSharedPreferences(SafetyMonitorService.PREFS, Context.MODE_PRIVATE).getBoolean("armed", false)) { state = "cancelled"; return true }
    if (test) { state = "test_complete"; return true }
    try { SafetyActions.placeCall(context, target); state = "call_requested" } catch (_: Exception) { state = "call_failed" }
    return true
  }
}
