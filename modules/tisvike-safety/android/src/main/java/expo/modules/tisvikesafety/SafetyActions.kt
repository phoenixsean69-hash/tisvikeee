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
    val to = sanitize(raw) ?: throw IllegalArgumentException("Invalid trusted contact number")
    if (text.isBlank()) throw IllegalArgumentException("Empty SMS")
    if (context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED)
      throw SecurityException("SEND_SMS not granted")
    if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY_MESSAGING))
      throw IllegalStateException("SMS unsupported on this device")
    val subscriptionId = SubscriptionManager.getDefaultSmsSubscriptionId()
    if (subscriptionId == SubscriptionManager.INVALID_SUBSCRIPTION_ID)
      throw IllegalStateException("Choose a default SMS SIM in Android settings")
    @Suppress("DEPRECATION")
    val manager = if (Build.VERSION.SDK_INT >= 31) context.getSystemService(SmsManager::class.java)
      .createForSubscriptionId(subscriptionId) else SmsManager.getSmsManagerForSubscriptionId(subscriptionId)
    val segments = manager.divideMessage(text)
    if (segments.size > 1) manager.sendMultipartTextMessage(to, null, segments, null, null)
    else manager.sendTextMessage(to, null, text, null, null)
    return "submitted_to_android_not_delivery_verified"
  }
  fun placeCall(context: Context, raw: String): String {
    val to = sanitize(raw) ?: throw IllegalArgumentException("Invalid trusted contact number")
    if (context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED)
      throw SecurityException("CALL_PHONE not granted")
    val telecom = context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager
    telecom.placeCall(Uri.fromParts("tel", to, null), Bundle())
    return "requested_via_telecom_not_answer_verified"
  }
}
