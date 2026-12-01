package expo.modules.tisvikesafety

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import org.json.JSONObject
import org.json.JSONArray
import java.util.UUID

/** Per-message/per-part status. No phone numbers or message bodies are retained here. */
object SmsReceipts {
  private const val STORE = "tisvike_sms_receipts_v1"
  private const val KEY = "records"
  private const val CHANNEL = "tisvike_sms_outcome"
  private const val LIMIT = 80
  private const val MAX_AGE = 7L * 24 * 60 * 60 * 1000
  private fun prefs(c: Context) = c.getSharedPreferences(STORE, Context.MODE_PRIVATE)
  private fun records(c: Context) = try { JSONObject(prefs(c).getString(KEY, "{}") ?: "{}") } catch (_: Exception) { JSONObject() }
  private fun persist(c: Context, r: JSONObject) { check(prefs(c).edit().putString(KEY, r.toString()).commit()) { "Cannot save SMS outcome" } }
  private fun list(a: JSONArray): List<String> = (0 until a.length()).map { a.optString(it) }
  private fun status(r: JSONObject): String {
    val sent = list(r.getJSONArray("sent")); val delivered = list(r.getJSONArray("delivered"))
    return ReceiptStatus.calculate(sent, delivered)
  }
  @Synchronized fun create(c: Context, parts: Int): String {
    require(parts in 1..100)
    val id = UUID.randomUUID().toString(); val r = records(c); val now = System.currentTimeMillis()
    val ids = r.keys().asSequence().toList().sortedBy { r.optJSONObject(it)?.optLong("created") ?: 0L }
    ids.filter { now - (r.optJSONObject(it)?.optLong("created") ?: 0L) > MAX_AGE }.forEach { r.remove(it) }
    val remaining = ids.filter { r.has(it) }
    remaining.take((remaining.size - LIMIT + 1).coerceAtLeast(0)).forEach { r.remove(it) }
    val sent = JSONArray(); val delivered = JSONArray(); repeat(parts) { sent.put("pending"); delivered.put("pending") }
    r.put(id, JSONObject().put("created", now).put("sent", sent).put("delivered", delivered).put("status", "submitted"))
    persist(c, r); return id
  }
  fun intent(c: Context, id: String, part: Int, kind: String): PendingIntent {
    val i = Intent(c, SmsReceiptReceiver::class.java).setAction("tisvike.sms.$kind")
      .setData(Uri.parse("tisvike-receipt://$id/$kind/$part"))
      .putExtra("id", id).putExtra("part", part).putExtra("kind", kind)
    // Android's delivery callback includes the status-report PDU; mutable is required to receive it.
    // Explicit, non-exported receiver + unique immutable identity; sent callback needs no fill-in extras.
    val flag = if (Build.VERSION.SDK_INT >= 31 && kind == "delivered") PendingIntent.FLAG_MUTABLE else if (kind == "delivered") 0 else PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_ONE_SHOT or flag)
  }
  @Synchronized fun failSubmission(c: Context, id: String) {
    val r = records(c); val item = r.optJSONObject(id) ?: return
    item.put("status", "submission_uncertain"); persist(c, r)
  }
  @Synchronized fun record(c: Context, id: String, part: Int, kind: String, ok: Boolean): String? {
    if (kind != "sent" && kind != "delivered") return null
    val r = records(c); val item = r.optJSONObject(id) ?: return null
    val a = item.getJSONArray(kind); if (part !in 0 until a.length()) return null
    if (a.optString(part) != "pending") return null
    a.put(part, if (ok) "ok" else "failed")
    val prior = item.optString("status"); val next = status(item)
    item.put("status", next); persist(c, r)
    return if (prior != next && next != "submitted") next else null
  }
  @Synchronized fun snapshot(c: Context): String = records(c).toString()
  fun notify(c: Context, id: String, status: String): String {
    val message = when(status) {
      "delivered" -> "Text message delivery confirmed. Reading is not confirmed."
      "transmitted" -> "Text message sent. Waiting for delivery confirmation."
      "transmission_failed" -> "Text message transmission failed or was incomplete. Check your fallback options."
      else -> "Text message delivery is not confirmed."
    }
    try {
      val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel(CHANNEL, "Text message outcomes", NotificationManager.IMPORTANCE_DEFAULT))
      val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, CHANNEL) else Notification.Builder(c)
      nm.notify(id.hashCode(), b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Tisvike message status")
        .setContentText(message).setStyle(Notification.BigTextStyle().bigText(message)).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build())
    } catch (_: Exception) { }
    return message
  }
}

class SmsReceiptReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra("id") ?: return
    val kind = intent.getStringExtra("kind") ?: return
    val part = intent.getIntExtra("part", -1)
    if (intent.data?.toString() != "tisvike-receipt://$id/$kind/$part" || intent.action != "tisvike.sms.$kind") return
    val ok = if (kind == "delivered") {
      // A delivery broadcast by itself is not proof of successful delivery: require a decodable success status report.
      val pdu = intent.getByteArrayExtra("pdu")
      val format = intent.getStringExtra("format")
      val msg = try { if (pdu != null && format != null) android.telephony.SmsMessage.createFromPdu(pdu, format) else null } catch (_: Exception) { null }
      // GSM status 0 and CDMA success 0 are the conservative success case.
      resultCode == Activity.RESULT_OK && msg != null && msg.isStatusReportMessage && msg.status == 0
    } else resultCode == Activity.RESULT_OK
    val state = try { SmsReceipts.record(context, id, part, kind, ok) } catch (_: Exception) { null } ?: return
    val speech = SmsReceipts.notify(context, id, state)
    // Generic speech avoids reading contacts or private message contents aloud. No microphone is used.
    if (!context.getSharedPreferences("tisvike_voice_feedback", Context.MODE_PRIVATE).getBoolean("sms_voice", true)) return
    val pending = goAsync(); val handler = Handler(Looper.getMainLooper()); var tts: TextToSpeech? = null; var finished = false
    fun finish() { if (finished) return; finished = true; try { tts?.stop(); tts?.shutdown() } catch (_: Exception) { }; pending.finish() }
    handler.postDelayed({ finish() }, 7500L)
    try { tts = TextToSpeech(context.applicationContext) { result -> handler.post {
      if (finished) return@post
      if (result == TextToSpeech.SUCCESS) { tts?.language = java.util.Locale.ENGLISH; tts?.speak(speech, TextToSpeech.QUEUE_FLUSH, null, id) } else finish()
    } } } catch (_: Exception) { finish() }
  }
}
