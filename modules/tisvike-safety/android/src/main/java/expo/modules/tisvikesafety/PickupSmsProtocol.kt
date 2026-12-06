package expo.modules.tisvikesafety

/** Strict parser: no other personal SMS is retained or processed by Tisvike. */
data class PickupSms(val id:String,val pickup:String,val destination:String,val drop:String)
object PickupSmsProtocol {
  private val request = Regex("TISVIKE PICKUP V1 ([a-f0-9]{32})")
  private val coord = Regex("-?[0-9]{1,3}\\.[0-9]{6},-?[0-9]{1,3}\\.[0-9]{6}")
  fun point(value:String):Boolean {
    if(!coord.matches(value))return false
    val parts=value.split(',');val a=parts[0].toDoubleOrNull()?:return false;val b=parts[1].toDoubleOrNull()?:return false
    return a in -90.0..90.0 && b in -180.0..180.0
  }
  fun phone(value:String):String? {
    val p=value.trim().replace(Regex("[ ()-]"),"")
    val normalized=if(p.matches(Regex("0[0-9]{9}"))) "+263"+p.substring(1) else if(p.matches(Regex("263[0-9]{9}"))) "+"+p else p
    return normalized.takeIf{it.matches(Regex("\\+[1-9][0-9]{7,14}"))}
  }
  fun parse(body:String):PickupSms? {
    if(body.length>400||body.any{it.code>126||(it.code<32&&it!='\n'&&it!='\r')})return null
    val lines=body.replace("\r\n","\n").split('\n')
    if(lines.size!=5||lines[4]!="Please call me to confirm safe pickup.")return null
    val id=request.matchEntire(lines[0])?.groupValues?.get(1)?:return null
    if(!lines[1].startsWith("Pickup: ")||!lines[2].startsWith("Destination: ")||!lines[3].startsWith("Drop: "))return null
    val p=lines[1].removePrefix("Pickup: ");val d=lines[2].removePrefix("Destination: ");val dest=lines[3].removePrefix("Drop: ")
    if((p!="UNKNOWN"&&!point(p))||!point(dest)||d.length !in 2..64||d!=d.trim())return null
    return PickupSms(id,p,d,dest)
  }
}
