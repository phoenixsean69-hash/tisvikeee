package expo.modules.tisvikesafety

/** TVP v1 local incident envelope. This is not a wire protocol or recipient ACK. */
data class Incident(val id: String, val source: String, val created: Long, val priority: Int = 0, val version: Int = 1)
// SMS_DIAGNOSTICS_V1: controlled messages only; no recipient numbers or message content.
class SafetyActionFailure(message: String, cause: Throwable? = null): IllegalStateException(message, cause)
private fun safeFailure(e: Exception): String = if (e is SafetyActionFailure) e.message ?: "Safety action failed" else "Android action failed (${e.javaClass.simpleName})"
data class DispatchResult(val submitted: List<Int>, val failed: List<Int>, val callIndex: Int?, val callFailed: Boolean, val state: String, val journalDegraded: Boolean = false, val smsErrors: Map<String,String> = emptyMap(), val callError: String? = null)
interface IncidentStore {
  fun state(id: String): String?
  fun create(event: Incident, state: String)
  fun transition(id: String, state: String)
  fun action(id: String, channel: String, slot: Int, state: String, receipt: String? = null)
}
/** A single dispatcher instance serializes native and UI requests. No replay of ambiguous side effects. */
class IncidentCore(private val store: IncidentStore) {
  private val known = mutableMapOf<String,String>()
  private var degraded = false
  private fun persist(block: () -> Unit) { try { block() } catch (_: Exception) { degraded=true } }
  private fun state(id: String): String? = known[id] ?: try { store.state(id) } catch (_: Exception) { degraded=true; null }
  private fun create(event: Incident, state: String) { known[event.id]=state; persist { store.create(event,state) } }
  private fun transition(id: String, state: String) { known[id]=state; persist { store.transition(id,state) } }
  private fun action(id: String, channel: String, slot: Int, state: String, receipt: String?=null) = persist { store.action(id,channel,slot,state,receipt) }
  @Synchronized fun journalDegraded(): Boolean = degraded
  @Synchronized fun interrupt(id: String) { if(state(id)=="checking") transition(id,"interrupted_review_required") }
  @Synchronized fun begin(event: Incident): Boolean {
    if (state(event.id) != null) return false
    create(event, "checking")
    return true
  }
  @Synchronized fun cancel(id: String) {
    if (state(id) == "checking") transition(id, "cancelled")
  }
  @Synchronized fun dispatch(event: Incident, count: Int, sms: Boolean, calls: Boolean,
    allowed: () -> Boolean, send: (Int) -> String, call: (Int) -> Unit): DispatchResult {
    require(count in 1..10 && (sms || calls))
    val prior = state(event.id)
    if (prior != null && prior != "checking") return DispatchResult(emptyList(),emptyList(),null,false,"duplicate_suppressed",degraded)
    if (prior == null) create(event, "approved") else transition(event.id,"approved")
    if (!allowed()) { transition(event.id,"cancelled"); return DispatchResult(emptyList(),emptyList(),null,false,"cancelled",degraded) }
    transition(event.id,"dispatching")
    val submitted = mutableListOf<Int>(); val failed = mutableListOf<Int>(); var callIndex: Int? = null
    var stopped = false
    val smsErrors = mutableMapOf<String,String>(); var callError: String? = null
    if (sms) for (i in 0 until count) {
      if (!allowed()) { stopped = true; break }
      action(event.id,"sms",i,"attempting")
      val receipt = try { send(i) } catch (e: Exception) { smsErrors[i.toString()] = safeFailure(e); null }
      if (receipt == null) { failed.add(i); action(event.id,"sms",i,"failed_or_uncertain") }
      else { submitted.add(i); action(event.id,"sms",i,"submitted",receipt) }
    }
    if (calls) for (i in 0 until count) {
      if (!allowed()) { stopped = true; break }
      action(event.id,"call",i,"attempting")
      val requested = try { call(i); true } catch (e: Exception) { callError = safeFailure(e); false }
      action(event.id,"call",i,if(requested) "requested" else "failed_or_uncertain")
      if (requested) { callIndex=i; break }
      // A thrown Telecom request may be ambiguous. Do not dial another number automatically.
      break
    }
    val callFailed = calls && callIndex == null
    val end = if(stopped) "partially_cancelled" else if(failed.isNotEmpty() || callFailed) "review_required" else "attempts_recorded"
    transition(event.id,end)
    return DispatchResult(submitted,failed,callIndex,callFailed,end,degraded,smsErrors,callError)
  }
}
