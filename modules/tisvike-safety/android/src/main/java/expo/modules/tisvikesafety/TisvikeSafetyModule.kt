package expo.modules.tisvikesafety

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Android-only, foreground-triggered safety actions for contacts who opted in. */
class TisvikeSafetyModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TisvikeSafety")

    AsyncFunction("sendDirectSms") { number: String, text: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("Android application not ready")
      if (context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("SEND_SMS permission was not granted")
      if (!Regex("^\\+?[0-9]{7,15}$").matches(number)) throw IllegalArgumentException("Invalid trusted contact number")
      if (text.isBlank()) throw IllegalArgumentException("Empty SOS message")
      if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY_MESSAGING))
        throw IllegalStateException("This device does not support cellular SMS")
      val subscriptionId = SubscriptionManager.getDefaultSmsSubscriptionId()
      if (subscriptionId == SubscriptionManager.INVALID_SUBSCRIPTION_ID)
        throw IllegalStateException("Select a default SMS SIM in Android settings")
      @Suppress("DEPRECATION")
      val manager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        context.getSystemService(SmsManager::class.java).createForSubscriptionId(subscriptionId)
      } else {
        SmsManager.getSmsManagerForSubscriptionId(subscriptionId)
      }
      val segments = manager.divideMessage(text)
      if (segments.size > 1) {
        manager.sendMultipartTextMessage(number, null, segments, null, null)
      } else {
        manager.sendTextMessage(number, null, text, null, null)
      }
      // Android accepted the send request; this is NOT a sent/delivered receipt.
      "submitted_to_android"
    }

    AsyncFunction("callDirect") { number: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("Android application not ready")
      if (context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED)
        throw SecurityException("CALL_PHONE permission was not granted")
      // Intentionally exclude emergency shortcodes; users must dial those with the system dialer.
      if (!Regex("^\\+?[0-9]{7,15}$").matches(number)) throw IllegalArgumentException("Invalid trusted contact number")
      val intent = Intent(Intent.ACTION_CALL, Uri.parse("tel:$number"))
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      // This means Android was asked to start a call, not that it connected.
      "call_initiated"
    }
  }
}
