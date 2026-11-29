package expo.modules.tisvikesafety

import android.os.SystemClock

object VolumeShakeGate {
  private var mode = 0
  private var until = 0L
  private var generation = 0
  @Synchronized fun configure(next: Int) {
    val safe = if (next == 1 || next == 2) next else 0
    if (mode != safe) { until = 0L; mode = safe }
  }
  @Synchronized fun canArm(): Boolean = mode != 0
  @Synchronized fun arm(): Boolean {
    if (mode == 0) return false
    generation = if (generation == Int.MAX_VALUE) 1 else generation + 1
    until = SystemClock.elapsedRealtime() + 20000L
    return true
  }
  @Synchronized fun token(source: Int): Int = if (mode == source && until > SystemClock.elapsedRealtime()) generation else 0
  @Synchronized fun seconds(): Int = if (mode != 0) ((until - SystemClock.elapsedRealtime() + 999L).coerceAtLeast(0L) / 1000L).toInt() else 0
  @Synchronized fun consume(source: Int, id: Int): Boolean {
    if (id == 0 || token(source) != id) return false
    until = 0L
    return true
  }
  @Synchronized fun clear() { until = 0L }
  @Synchronized fun disableNative() { if (mode == 2) { mode = 0; until = 0L } }
}
