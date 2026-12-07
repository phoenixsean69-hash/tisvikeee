package expo.modules.tisvikesafety.inzwi2
import kotlin.math.*
fun main(){
    fun audio(f:Double):ShortArray=ShortArray(48000){i->if(i in 8000..32000)(7000*sin(i*f/16000*2*PI)).toInt().toShort() else 0}
    val e=PersonalVoiceCore.make(0,audio(320.0));check(e.rows.size in 8..167)
    check(e.hash==PersonalVoiceCore.make(0,audio(320.0)).hash)
    check(runCatching{PersonalVoiceCore.make(0,ShortArray(48000))}.isFailure)
    check(runCatching{PersonalVoiceCore.make(0,ShortArray(48000){32767})}.isFailure)
    check(runCatching{PersonalVoiceCore.add(listOf(e),e)}.isFailure)
    check(!PersonalVoiceCore.complete(listOf(e)))
    val examples=(0..4).flatMap{c->(0..5).map{n->PersonalVoiceCore.Example(c,(c*6+n).toString(16).padStart(64,'0'),Array(30){i->DoubleArray(26){j->sin(i*.23+j*.4+c*1.3)+c*3+n*.001}})}}
    PersonalVoiceCore.validate(examples);check(PersonalVoiceCore.complete(examples))
    val query=PersonalVoiceCore.Example(0,"f".repeat(64),Array(30){i->DoubleArray(26){j->sin(i*.23+j*.4)+.003}})
    val result=PersonalVoiceCore.inspect(examples,query);check(result.first?.label==0);check(result.second?.label==0)
    check(runCatching{PersonalVoiceCore.inspect(examples,examples.first())}.isFailure)
    println("PASS: 11 enrolment, synthetic recognition and rejection assertions")
}
