package expo.modules.tisvikesafety

private class MemoryStore: IncidentStore {
  val states=mutableMapOf<String,String>(); val trace=mutableListOf<String>(); var fail=false
  override fun state(id:String):String? { if(fail) error("storage unavailable");return states[id] }
  override fun create(event:Incident,state:String){if(fail)error("storage unavailable");check(!states.containsKey(event.id));states[event.id]=state;trace.add("create:$state")}
  override fun transition(id:String,state:String){if(fail)error("storage unavailable");states[id]=state;trace.add("state:$state")}
  override fun action(id:String,channel:String,slot:Int,state:String,receipt:String?){if(fail)error("storage unavailable");trace.add("$channel:$slot:$state")}
}
fun main(){
  val store=MemoryStore();val core=IncidentCore(store);val trace=mutableListOf<String>();var passed=0
  fun e(id:String)=Incident(id,"test",0)
  fun run(id:String,sms:Boolean=true,calls:Boolean=true,allowed:()->Boolean={true},send:(Int)->String={i->trace.add("sms:$i");"receipt:$i"},call:(Int)->Unit={i->trace.add("call:$i");Unit})=core.dispatch(e(id),2,sms,calls,allowed,send,call)
  fun test(block:()->Unit){block();passed++}
  test { check(core.begin(e("cancel")));core.cancel("cancel");check(run("cancel").state=="duplicate_suppressed");check(trace.isEmpty()) }
  test { val r=run("ok");check(r.submitted==listOf(0,1)&&r.callIndex==0&&r.state=="attempts_recorded");check(trace==listOf("sms:0","sms:1","call:0"));check(store.trace.contains("sms:0:attempting"));trace.clear() }
  test { check(run("ok").state=="duplicate_suppressed"&&trace.isEmpty()) }
  test { val r=run("failed",send={error("uncertain")});check(r.failed==listOf(0,1)&&r.callIndex==0&&r.state=="review_required");check(trace==listOf("call:0"));trace.clear() }
  test { val r=run("callOnly",sms=false);check(r.submitted.isEmpty()&&trace==listOf("call:0"));trace.clear() }
  test { val r=run("smsOnly",calls=false);check(r.callIndex==null&&trace==listOf("sms:0","sms:1"));trace.clear() }
  test { val r=run("denied",allowed={false});check(r.state=="cancelled"&&trace.isEmpty()) }
  test { check(core.begin(e("interrupt")));core.interrupt("interrupt");check(run("interrupt").state=="duplicate_suppressed"&&trace.isEmpty()) }
  test { var allow=true;val r=run("revoked",allowed={allow},send={allow=false;"r"});check(r.state=="partially_cancelled"&&r.submitted==listOf(0)&&trace.isEmpty()) }
  test { val r=run("uncertainCall",sms=false,call={i->trace.add("call:$i");error("ambiguous")});check(r.callFailed&&trace==listOf("call:0"));trace.clear() }
  test { store.fail=true;val r=run("diskError");check(r.journalDegraded&&r.callIndex==0&&trace==listOf("sms:0","sms:1","call:0"));trace.clear();check(run("diskError").state=="duplicate_suppressed"&&trace.isEmpty());store.fail=false }
  test { val other=IncidentCore(store);check(other.dispatch(e("ok"),1,true,false,{true},{error("must not send")},{error("must not call")}).state=="duplicate_suppressed") }
  println("PASS: $passed pure Kotlin incident tests")
}
