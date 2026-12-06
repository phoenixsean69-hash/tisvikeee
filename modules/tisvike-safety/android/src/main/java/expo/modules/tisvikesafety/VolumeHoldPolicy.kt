package expo.modules.tisvikesafety

/** Require evidence of a long physical hold. Never infer a hold from DOWN alone. */
class VolumeHoldPolicy {
  companion object { const val HOLD_MS = 700L; const val MAX_HOLD_MS = 10000L }
  private var started = -1L
  private var testOnly = false
  private var fired = false
  fun reset() { started = -1L; fired = false }
  fun down(downTime: Long, eligible: Boolean, test: Boolean) {
    reset()
    if (eligible && downTime >= 0L) { started = downTime; testOnly = test }
  }
  fun observe(downTime: Long, eventTime: Long, release: Boolean, canceled: Boolean,
              eligible: Boolean, test: Boolean): Boolean {
    if (started < 0L || downTime != started || canceled || !eligible || test != testOnly) {
      reset(); return false
    }
    val duration = eventTime - started
    if (duration < 0L || duration > MAX_HOLD_MS) { reset(); return false }
    val arm = !fired && duration >= HOLD_MS
    if (arm) fired = true
    if (release) reset()
    return arm
  }
}
