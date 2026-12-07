package expo.modules.tisvikesafety.inzwi2
fun main(){
 val d=PersonalRideDialogue();fun phase(t:Long)=d.snapshot(t)["dialoguePhase"]
 d.command(0,1,3,true);check(phase(0)=="wake")
 d.wake(10,1,false);check(phase(10)=="wake")
 d.wake(20,1,true);check(phase(20)=="intent")
 d.command(30,1,1,true);check(phase(30)=="intent")
 d.command(40,2,3,true);check(phase(40)=="intent")
 d.command(50,3,1,false);check(phase(50)=="intent")
 d.command(60,4,2,true);check(phase(60)=="confirm")
 d.command(70,4,3,true);check(phase(70)=="confirm")
 d.command(80,5,3,true);check(d.snapshot(80)["reviewReady"]==true)
 d.command(90,6,4,true);check(phase(90)=="cancelled");check(d.snapshot(90)["reviewReady"]==false)
 check(phase(5090)=="wake")
 d.wake(6000,7,true);check(phase(21000)=="wake")
 d.wake(22000,8,true);d.command(23000,9,1,true);check(phase(43000)=="wake")
 d.wake(44000,10,true);d.command(45000,11,1,true);d.command(46000,12,3,true);check(phase(76000)=="wake")
 d.wake(77000,13,true);d.reset();check(phase(77000)=="wake")
 val examples=(0..4).flatMap{c->(0..5).map{n->PersonalVoiceCore.Example(c,(c*6+n).toString(16).padStart(64,'0'),Array(30){i->DoubleArray(26){j->kotlin.math.sin(i*.23+j*.4+c*1.3)+c*3+n*.001}})}}
 val stream=PersonalVoiceStream(examples)
 repeat(10){stream.feed(ShortArray(320))}
 repeat(20){stream.feed(ShortArray(320){i->(5000*kotlin.math.sin(i*.2)).toInt().toShort()})}
 repeat(25){stream.feed(ShortArray(320))}
 val finished=checkNotNull(stream.takeCompleted());check(finished.first==1);check(finished.second.size in 8000..80000);check(stream.takeCompleted()==null);finished.second.fill(0)
 repeat(260){stream.feed(ShortArray(320){i->(5000*kotlin.math.sin(i*.2)).toInt().toShort()})};repeat(30){stream.feed(ShortArray(320))};check(stream.takeCompleted()==null)
 stream.reset();check(stream.takeCompleted()==null)
 println("PASS: completed utterance once, bounded audio, overflow discarded and reset")
 println("PASS: dialogue state, consensus, same utterance, out-of-order, rejection, cancellation and expiry")
}
