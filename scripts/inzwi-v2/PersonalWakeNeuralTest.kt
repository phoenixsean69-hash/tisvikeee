package expo.modules.tisvikesafety.inzwi2
import kotlin.math.*
fun main(){
 val examples=(0..4).flatMap{c->(0..5).map{n->PersonalVoiceCore.Example(c,(c*6+n).toString(16).padStart(64,'0'),Array(30){i->DoubleArray(26){j->sin(i*.23+j*.4+c*1.3)+c*3+n*.001}})}}
 fun rows(c:Int,n:Int=30)=List(n){i->DoubleArray(26){j->sin(i*.23+j*.4+c*1.3)+c*3+.0035}}
 val a=PersonalWakeNeural.fit(examples);val b=PersonalWakeNeural.fit(examples)
 val p=a.score(rows(0,23));val q=a.score(rows(4,23));println("Synthetic positive=$p competing=$q")
 check(p>=PersonalWakeNeural.THRESHOLD);check(q<PersonalWakeNeural.THRESHOLD);check(p==b.score(rows(0,23)));check(p in 0.0..1.0)
 val prefix=rows(0,23);val extended=rows(0,30);check(a.score(prefix)==a.score(extended.take(23)))
 check(runCatching{a.score(rows(0,11))}.isFailure);check(runCatching{PersonalWakeNeural.fit(examples.dropLast(1))}.isFailure);check(runCatching{PersonalWakeNeural.fit(examples){true}}.isFailure)
 check(rows(0).size==30);a.clear();check(a.score(rows(0))==.5);println("PASS: 9 assertions; synthetic feature fixtures, not speech accuracy")
}
