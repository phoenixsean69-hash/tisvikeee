package expo.modules.tisvikesafety

/** A carrier report never proves that a human has read the SMS. */
object ReceiptStatus {
  fun calculate(sent: List<String>, delivered: List<String>): String {
    require(sent.isNotEmpty() && sent.size == delivered.size)
    return when {
      delivered.all { it == "ok" } -> "delivered"
      sent.any { it == "failed" } -> "transmission_failed"
      sent.all { it == "ok" } && delivered.any { it == "failed" } -> "delivery_not_confirmed"
      sent.all { it == "ok" } -> "transmitted"
      else -> "submitted"
    }
  }
}
