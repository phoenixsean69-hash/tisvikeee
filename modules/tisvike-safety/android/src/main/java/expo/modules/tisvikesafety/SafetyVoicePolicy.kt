package expo.modules.tisvikesafety

import java.util.Locale

/** SAFETY_VOICE_CHECK_V1. Only final, exact affirmative responses qualify.
 * Missing/unreliable confidence, alternatives that disagree, or any other text do not cancel. */
object SafetyVoicePolicy {
  private val safe = setOf("yes", "yeah", "boe", "i m ok", "i m okay", "im ok", "im okay", "i am ok", "i am okay", "yes i m ok", "yes i m okay", "yes i am ok", "yes i am okay", "yeah i m ok", "yeah i m okay", "yeah i am ok", "yeah i am okay")
  fun normalize(raw: String): String = raw.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), " ").trim()
  fun accepts(texts: List<String>, scores: FloatArray?): Boolean {
    if (texts.isEmpty() || scores == null || scores.size != texts.size) return false
    if (!scores[0].isFinite() || scores[0] < 0.90f || scores[0] > 1f) return false
    return texts.all { it.length <= 80 && normalize(it) in safe }
  }
}
