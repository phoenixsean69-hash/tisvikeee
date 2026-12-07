package expo.modules.tisvikesafety.inzwi2

/** Monotonic, session-local observation only; never authorizes dispatch. */
class PersonalRideDialogue {
    private var phase="wake"
    private var deadline=0L
    private var segment=0
    private var intent=""
    private var last=""
    fun expire(now:Long) { if(phase!="wake"&&now>=deadline) reset() }
    fun reset(){phase="wake";deadline=0;segment=0;intent="";last=""}
    fun awaiting(now:Long):Boolean {expire(now);return phase!="wake"}
    fun wake(now:Long,id:Int,consensus:Boolean){expire(now);if(phase=="wake"&&consensus&&id>0){phase="intent";deadline=now+15000;segment=id;last="Tisvike"}}
    fun command(now:Long,id:Int,label:Int,accepted:Boolean){
        expire(now);if(phase=="wake"||id<=segment||!accepted||label !in 1..4)return
        segment=id
        if(label==4){phase="cancelled";intent="";last="Kanzura";deadline=now+5000;return}
        when(phase){
            "intent" -> if(label==1||label==2){intent=PersonalVoiceCore.labels[label];last=intent;phase="confirm";deadline=now+20000}
            "confirm" -> if(label==3){last="Hongu";phase="review";deadline=now+30000}
        }
    }
    fun snapshot(now:Long):Map<String,Any>{expire(now);return mapOf("dialoguePhase" to phase,"rideIntent" to intent,"lastCommand" to last,"dialogueRemainingMs" to (deadline-now).coerceAtLeast(0L).toDouble(),"reviewReady" to (phase=="review"))}
}
