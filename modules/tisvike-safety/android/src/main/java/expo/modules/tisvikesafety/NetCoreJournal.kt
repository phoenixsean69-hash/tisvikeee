package expo.modules.tisvikesafety

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import org.json.JSONObject
import java.util.UUID

/** Stores only event metadata, channel/slot and receipt IDs; never contacts, message bodies or GPS. */
private class Journal(context: Context): IncidentStore {
  private val prefs = context.applicationContext.getSharedPreferences("tisvike_netcore_v1", Context.MODE_PRIVATE)
  private fun read(): JSONObject = JSONObject(prefs.getString("events", "{}") ?: "{}")
  private fun write(r: JSONObject) { check(prefs.edit().putString("events",r.toString()).commit()) { "Emergency journal write failed" } }
  var recoveryFailed = false
    private set
  init { try {
    val r=read(); var changed=false
    for(id in r.keys().asSequence().toList()) {
      val e=r.getJSONObject(id)
      if(e.optString("state") in listOf("checking","approved","dispatching")) { e.put("state","interrupted_review_required"); changed=true }
    }
    if(changed) write(r)
  } catch (_: Exception) { recoveryFailed=true } }
  @Synchronized override fun state(id: String): String? = read().optJSONObject(id)?.optString("state")
  @Synchronized override fun create(event: Incident,state: String) {
    val r=read(); check(!r.has(event.id))
    // Bounded journal. Never evict active incidents; remove oldest terminal records first.
    val terminal=r.keys().asSequence().toList().filter { r.getJSONObject(it).optString("state") !in listOf("checking","approved","dispatching") }.sortedBy { r.getJSONObject(it).optLong("created") }
    terminal.take((r.length()-99).coerceAtLeast(0)).forEach { r.remove(it) }
    check(r.length()<100) { "Emergency journal full" }
    r.put(event.id,JSONObject().put("id",event.id).put("version",event.version).put("priority",event.priority).put("created",event.created).put("source",event.source).put("state",state).put("actions",JSONObject()))
    write(r)
  }
  @Synchronized override fun transition(id: String,state: String) {
    val r=read(); r.getJSONObject(id).put("state",state).put("updated",System.currentTimeMillis()); write(r)
  }
  @Synchronized override fun action(id: String,channel: String,slot: Int,state: String,receipt: String?) {
    val r=read(); val a=JSONObject().put("state",state)
    if(receipt!=null) a.put("receipt",receipt.substringAfterLast(':'))
    r.getJSONObject(id).getJSONObject("actions").put("$channel:$slot",a);write(r)
  }
  @Synchronized fun snapshot(): String = read().toString()
}

object NetCoreJournal {
  private var journal: Journal?=null
  private var core: IncidentCore?=null
  @Synchronized private fun init(c: Context): IncidentCore {
    if(core==null) { val j=Journal(c);journal=j;core=IncidentCore(j) }
    return core!!
  }
  fun event(source: String): Incident = Incident(UUID.randomUUID().toString(),source,System.currentTimeMillis())
  fun begin(c: Context,event: Incident): Boolean = init(c).begin(event)
  fun cancel(c: Context,event: Incident) = init(c).cancel(event.id)
  fun interrupt(c: Context,event: Incident) = init(c).interrupt(event.id)
  fun dispatch(c: Context,event: Incident,numbers: List<String>,text: String,sms: Boolean,calls: Boolean,allowed: ()->Boolean): DispatchResult {
    return init(c).dispatch(event,numbers.size,sms,calls,allowed,{i->SafetyActions.sendSms(c,numbers[i],text)},{i->SafetyActions.placeCall(c,numbers[i]);Unit})
  }
  fun snapshot(c: Context): String { val engine=init(c);return JSONObject().put("degraded",(engine.journalDegraded() || journal!!.recoveryFailed)).put("events",JSONObject(journal!!.snapshot())).toString() }
  fun network(c: Context): Map<String,Any> {
    val cm=c.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val caps=cm.activeNetwork?.let { cm.getNetworkCapabilities(it) }
    return mapOf("validated" to (caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)==true),
      "internetCapability" to (caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)==true),
      "wifi" to (caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)==true),
      "cellularData" to (caps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)==true),
      "metered" to cm.isActiveNetworkMetered)
  }
}
