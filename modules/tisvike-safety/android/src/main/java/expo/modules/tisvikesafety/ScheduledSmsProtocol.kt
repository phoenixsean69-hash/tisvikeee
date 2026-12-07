package expo.modules.tisvikesafety

import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

// Pure parser: accepts only the versioned planned-ride protocol.
object ScheduledSmsProtocol {
  data class Receipt(val id:String,val type:String,val decision:String?,val pickupAt:Long?)
  private val requestHead=Regex("TISVIKE PLAN V1 ([a-f0-9]{32})")
  private val replyHead=Regex("TISVIKE PLAN REPLY V1 ([a-f0-9]{32}) (ACCEPT|DECLINE|CANCEL)")
  private val prefixes=listOf("Time UTC: ","Pickup: ","Pickup GPS: ","Destination: ","Drop GPS: ","Clothing: ")
  fun phone(raw:String):String? {
    val s=raw.replace(Regex("[ ()-]"),"").replace(Regex("^0([0-9]{9})$"),"+263$1").replace(Regex("^263([0-9]{9})$"),"+263$1")
    return s.takeIf{it.matches(Regex("\\+263[0-9]{9}"))}
  }
  private fun field(s:String,min:Int,max:Int)=s.length in min..max && s==s.trim() && s.all{it in ' '..'~'}
  private fun coord(s:String):Boolean {
    if(s.length>64||!s.matches(Regex("-?[0-9]+(?:\\.[0-9]+)?,-?[0-9]+(?:\\.[0-9]+)?")))return false
    val a=s.split(',').map{it.toDoubleOrNull()?:return false}
    return a[0].isFinite()&&a[1].isFinite()&&a[0] in -90.0..90.0&&a[1] in -180.0..180.0
  }
  private fun time(s:String):Long? {
    if(!s.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z")))return null
    val f=SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.US).apply{isLenient=false;timeZone=TimeZone.getTimeZone("UTC")}
    return try{f.parse(s)?.takeIf{f.format(it)==s}?.time}catch(_:Exception){null}
  }
  fun parse(raw:String):Receipt? {
    if(raw.length>1024)return null
    val body=raw.replace("\r\n","\n").removeSuffix("\n")
    replyHead.matchEntire(body)?.let{return Receipt(it.groupValues[1],"reply",it.groupValues[2].lowercase(Locale.US),null)}
    val lines=body.split('\n');if(lines.size!=7)return null
    val head=requestHead.matchEntire(lines[0])?:return null
    if(prefixes.indices.any{!lines[it+1].startsWith(prefixes[it])})return null
    val v=prefixes.indices.map{lines[it+1].substring(prefixes[it].length)}
    val at=time(v[0])?:return null
    if(!field(v[1],2,100)||!coord(v[2])||!field(v[3],2,64)||!coord(v[4])||!field(v[5],0,200))return null
    return Receipt(head.groupValues[1],"request",null,at)
  }
  fun allowed(r:Receipt,role:String,now:Long):Boolean = when(role){
    "driver" -> r.type=="request" && r.pickupAt!=null && r.pickupAt>now && r.pickupAt-now<=90L*86400000 || r.type=="reply"&&r.decision=="cancel"
    "user" -> r.type=="reply"
    else -> false
  }
}
