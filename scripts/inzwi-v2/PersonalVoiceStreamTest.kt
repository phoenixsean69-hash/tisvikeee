package expo.modules.tisvikesafety.inzwi2
import kotlin.math.*
fun main(){
 val examples=(0..4).flatMap{c->(0..5).map{n->PersonalVoiceCore.Example(c,(c*6+n).toString(16).padStart(64,'0'),Array(30){i->DoubleArray(26){j->sin(i*.23+j*.4+c*1.3)+c*3+n*.001}})}}
 fun row(i:Int,c:Int=0)=DoubleArray(26){j->sin(i*.23+j*.4+c*1.3)+c*3+.003}
 fun energy(i:Int)=if(i%3==0)-24.0 else -34.0
 val m=PersonalWakeMatcher(examples);val hits=(0 until 30).mapNotNull{m.step(row(it),energy(it))};check(hits.size==1);check(hits[0].step<30);check(hits[0].coverage>=.65)
 m.reset();check((0 until 10).none{m.step(row(it),energy(it))!=null});m.reset();check((0 until 30).none{m.step(row(it,2),energy(it))!=null})
 m.reset();check((0 until 30).none{m.step(row(it),-75.0)!=null});m.reset();check((0 until 30).none{m.step(row(it),-25.0)!=null});m.reset();check((0 until 30).none{m.step(row(it),energy(it),false)!=null})
 m.reset();check((0 until 30).count{m.step(row(it),energy(it))!=null}==1)
 val stream=PersonalVoiceStream(examples);repeat(100){check(stream.feed(ShortArray(320))==null)};check(stream.candidates==0);check(stream.processed==32000L)
 repeat(100){check(stream.feed(ShortArray(320){32767})==null)};check(stream.candidates==0)
 stream.reset();check(stream.processed==0L);check(runCatching{stream.feed(ShortArray(319))}.isFailure)
 repeat(260){stream.feed(ShortArray(320){i->(5000*sin(i*.2)).toInt().toShort()})};val count=stream.candidates;repeat(100){stream.feed(ShortArray(320){i->(5000*sin(i*.2)).toInt().toShort()})};check(stream.candidates==count)
 repeat(30){stream.feed(ShortArray(320))};repeat(10){stream.feed(ShortArray(320){i->(5000*sin(i*.2)).toInt().toShort()})};check(stream.candidates==count+1)
 println("PASS: live prefix at row ${hits[0].step}, single event, reset, competing commands, quiet/stationary rejection, PCM bounds, overflow recovery (synthetic)")
}
