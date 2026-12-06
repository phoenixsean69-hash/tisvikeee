package expo.modules.tisvikesafety

import java.util.UUID

/** TISVIKE_LOCK_CHECK_V1: main-thread-only, process-local, per-incident cancellation. */
internal object LockCheckSession {
  data class Check(val token: String, val deadline: Long, val testOnly: Boolean)
  private var active: Check? = null
  private var cancelAction: (() -> Unit)? = null
  fun open(now: Long, testOnly: Boolean, cancel: () -> Unit): Check {
    val check = Check(UUID.randomUUID().toString(), now + 15000L, testOnly)
    active = check
    cancelAction = cancel
    return check
  }
  fun current(token: String?, now: Long): Check? = active?.takeIf { token == it.token && now < it.deadline }
  fun cancel(token: String?, now: Long): Boolean {
    if (current(token, now) == null) return false
    val action = cancelAction ?: return false
    clear()
    action()
    return true
  }
  fun clear() { active = null; cancelAction = null }
}
