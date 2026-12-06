package expo.modules.tisvikesafety

import org.json.JSONObject
import java.util.Locale

/** LOCKED_SAFETY_LOCATION_V1. A user-selected possible venue; never reported as verified GPS. */
object LockedSafetyLocation {
  private const val TTL = 12L * 60L * 60L * 1000L
  data class Venue(val name: String, val lat: Double, val lon: Double)
  fun parse(raw: String?, now: Long = System.currentTimeMillis()): Venue? {
    return try {
      if(raw.isNullOrBlank()) return null
      val j = JSONObject(raw)
      val locked = j.getLong("lockedAt"); val expires = j.getLong("expiresAt")
      if(locked <= 0L || locked > now || expires <= now || expires - locked != TTL) return null
      val label = j.getString("label").trim()
      val lat = j.getDouble("lat"); val lon = j.getDouble("lon")
      if(label.length !in 2..30 || label.any { it.isISOControl() } || !lat.isFinite() || !lon.isFinite() || lat !in -90.0..90.0 || lon !in -180.0..180.0) return null
      Venue(label, lat, lon)
    } catch (_: Exception) { null }
  }
  fun message(raw: String?, now: Long = System.currentTimeMillis()): String? {
    val v = parse(raw, now) ?: return null
    val url = String.format(Locale.US, "https://www.google.com/maps/search/?api=1&query=%.6f%%2C%.6f", v.lat, v.lon)
    return "Please come pick me up. GPS unavailable. I may be at ${v.name}, my selected safety location (NOT confirmed). Please call to confirm. $url - Tisvike SOS"
  }
}
