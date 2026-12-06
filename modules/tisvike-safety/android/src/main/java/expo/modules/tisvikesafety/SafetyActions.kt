package expo.modules.tisvikesafety

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Build
import android.telecom.TelecomManager
import android.telephony.SmsManager
import android.telephony.SubscriptionManager

/** Native SMS and call requests. Neither acceptance nor return proves delivery/answer. */
object SafetyActions {
  fun sanitize(raw: String): String? {
    val v = raw.replace(Regex("[\\s()\\-]"), "")
    return if (Regex("^\\+?[0-9]{7,15}$").matches(v)) v else null
  }
  fun sendSms(context: Context, raw: String, text: String): String {
    val to = sanitize(raw) ?: throw SafetyActionFailure("Invalid trusted contact number")
    if (text.isBlank()) throw SafetyActionFailure("Empty SMS")
    if (context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED)
      throw SafetyActionFailure("SEND_SMS permission not granted")
    // SMS_DIAGNOSTICS_V1: telephony.messaging was added in API 33.
    val feature = if (Build.VERSION.SDK_INT >= 33) PackageManager.FEATURE_TELEPHONY_MESSAGING else PackageManager.FEATURE_TELEPHONY
    if (!context.packageManager.hasSystemFeature(feature))
      throw SafetyActionFailure("Android reports no SMS telephony support")
    val subscriptionId = SubscriptionManager.getDefaultSmsSubscriptionId()
    if (subscriptionId == SubscriptionManager.INVALID_SUBSCRIPTION_ID)
      throw SafetyActionFailure("Choose a default SMS SIM in Android settings")
    @Suppress("DEPRECATION")
    val manager = try {
      if (Build.VERSION.SDK_INT >= 31) context.getSystemService(SmsManager::class.java)
        .createForSubscriptionId(subscriptionId) else SmsManager.getSmsManagerForSubscriptionId(subscriptionId)
    } catch (e: Exception) { throw SafetyActionFailure("SMS SIM/manager setup failed (${e.javaClass.simpleName})", e) }
    val segments = try { manager.divideMessage(text) } catch (e: Exception) { throw SafetyActionFailure("SMS encoding failed (${e.javaClass.simpleName})", e) }
    val id = try { SmsReceipts.create(context, segments.size) } catch (e: Exception) { throw SafetyActionFailure("SMS receipt storage failed (${e.javaClass.simpleName})", e) }
    try {
      val sent = ArrayList(segments.indices.map { SmsReceipts.intent(context, id, it, "sent") })
      val delivered = ArrayList(segments.indices.map { SmsReceipts.intent(context, id, it, "delivered") })
      if (segments.size > 1) manager.sendMultipartTextMessage(to, null, segments, sent, delivered)
      else manager.sendTextMessage(to, null, text, sent[0], delivered[0])
    } catch (e: Exception) {
      try { SmsReceipts.failSubmission(context, id) } catch (_: Exception) {}
      throw SafetyActionFailure("SMS request failed (${e.javaClass.simpleName})", e)
    }
    return "submitted_to_android_not_delivery_verified:$id"
  }
  fun placeCall(context: Context, raw: String): String {
    val to = sanitize(raw) ?: throw SafetyActionFailure("Invalid trusted contact number")
    if (context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED)
      throw SafetyActionFailure("CALL_PHONE permission not granted")
    val telecom = context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager
    try { telecom.placeCall(Uri.fromParts("tel", to, null), Bundle()) } catch (e: Exception) { throw SafetyActionFailure("Phone call request failed (${e.javaClass.simpleName})", e) }
    return "requested_via_telecom_not_answer_verified"
  }
}
