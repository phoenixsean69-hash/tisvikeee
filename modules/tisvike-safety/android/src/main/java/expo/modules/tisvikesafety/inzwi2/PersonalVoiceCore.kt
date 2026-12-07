package expo.modules.tisvikesafety.inzwi2

import kotlin.math.*
import java.security.MessageDigest

/** Foreground enrolment and observation only. No external actions. */
object PersonalVoiceCore {
    val labels=listOf("Tisvike","Ndinoda kuenda kumba","Nditsvagire mota","Hongu","Kanzura")
    const val REQUIRED=6
    const val MAX_SAMPLES=80000
    data class Example(val label:Int,val hash:String,val rows:Array<DoubleArray>)
    data class Candidate(val label:Int,val distance:Double,val margin:Double,val coverage:Double,val step:Int,val proposal:Boolean)
    fun make(label:Int,pcm:ShortArray):Example {
        require(label in 0..4 && pcm.size in 8000..MAX_SAMPLES){"Record for up to five seconds"}
        val clipped=pcm.count{abs(it.toInt())>=32760}.toDouble()/pcm.size
        require(clipped<.01){"Recording is clipping. Move the phone farther away."}
        val blocks=pcm.size/320
        val energy=DoubleArray(blocks){i->sqrt((0 until 320).sumOf{val v=pcm[i*320+it].toDouble();v*v}/320)}
        val maxR=energy.maxOrNull()?:0.0
        require(maxR>=400){"Recording is too quiet. Speak closer to the microphone."}
        val floor=energy.sortedArray()[(blocks*.2).toInt().coerceIn(0,blocks-1)]
        val threshold=max(180.0,max(floor*2.5,maxR*.06))
        val active=energy.indices.filter{energy[it]>=threshold}
        require(active.size>=12){"Not enough distinct speech energy. Try again in a quieter place."}
        val first=active.first();val last=active.last()
        require(last-first>=12){"Recording is too short."}
        require(last<blocks-3){"Leave a short silence after the phrase."}
        val cut=pcm.copyOfRange(max(0,first-3)*320,min(blocks,last+4)*320)
        val f=InzwiV2.Features();val frames=ArrayList<InzwiV2.Frame>()
        for(i in cut.indices step 16000)frames.addAll(f.feed(cut.copyOfRange(i,min(i+16000,cut.size))))
        val rows=frames.chunked(3).filter{it.size==3}.map{group->DoubleArray(26){j->group.map{if(j<13)it.cep[j] else it.delta[j-13]}.average()}}.toTypedArray()
        require(rows.size in 8..167 && rows.all{r->r.all{it.isFinite()}}){"Invalid acoustic features"}
        val bytes=ByteArray(pcm.size*2);for(i in pcm.indices){bytes[i*2]=pcm[i].toByte();bytes[i*2+1]=(pcm[i].toInt() shr 8).toByte()}
        val hash=MessageDigest.getInstance("SHA-256").digest(bytes).joinToString(""){"%02x".format(it.toInt() and 255)};bytes.fill(0)
        return Example(label,hash,rows)
    }
    fun validate(examples:List<Example>){
        require(examples.size<=REQUIRED*5 && examples.map{it.hash}.distinct().size==examples.size)
        require(examples.all{it.label in 0..4&&it.hash.matches(Regex("[a-f0-9]{64}"))&&it.rows.size in 8..167&&it.rows.all{r->r.size==26&&r.all{v->v.isFinite()&&abs(v)<10000}}})
        require((0..4).all{c->examples.count{it.label==c}<=REQUIRED})
    }
    fun add(old:List<Example>,e:Example):List<Example>{
        require(old.none{it.hash==e.hash}){"Exact duplicate recording"}
        require(old.count{it.label==e.label}<REQUIRED){"This phrase is already enrolled"}
        return (old+e).also{validate(it)}
    }
    fun complete(e:List<Example>)=(0..4).all{c->e.count{it.label==c}==REQUIRED}
    private class Alignment(val y:Array<DoubleArray>){
        private var d=DoubleArray(y.size+1){if(it==0)0.0 else Double.POSITIVE_INFINITY}
        fun step(x:DoubleArray,i:Int){val n=DoubleArray(y.size+1){Double.POSITIVE_INFINITY};for(j in max(1,(i+1)/2)..min(y.size,i*2)){
            val cost=x.indices.sumOf{(x[it]-y[j-1][it]).pow(2)}/26
            n[j]=minOf(d[j]+cost,n[j-1]+cost,d[j-1]+2*cost)
        };d=n}
        fun best(i:Int,prefix:Boolean):Pair<Double,Double>{
            var cost=Double.POSITIVE_INFINITY;var at=y.size
            val start=if(prefix)ceil(y.size*.65).toInt() else y.size
            for(j in start..y.size){val v=sqrt(d[j]/(i+j));if(v<cost){cost=v;at=j}}
            return cost to at.toDouble()/y.size
        }
    }
    /** Prefix replay from a new recording. No live trigger, no calibrated probability. */
    fun inspect(examples:List<Example>, query:Example):Pair<Candidate?,Candidate?>{
        validate(examples);require(complete(examples)){"Finish enrolling all five phrases"}
        require(examples.none{it.hash==query.hash}){"Use a fresh recording"}
        val all=examples.flatMap{it.rows.asList()};val mu=DoubleArray(26){j->all.map{it[j]}.average()}
        val sd=DoubleArray(26){j->sqrt(all.map{(it[j]-mu[j]).pow(2)}.average()).coerceAtLeast(.2)}
        fun norm(r:DoubleArray)=DoubleArray(26){j->(r[j]-mu[j])/sd[j]*(if(j>=13).5 else 1.0)}
        val align=examples.map{Alignment(it.rows.map(::norm).toTypedArray())};var early:Candidate?=null;var streak=0
        fun rank(i:Int,prefix:Boolean):List<Candidate>{
            val groups=(0..4).map{c->examples.indices.filter{examples[it].label==c}.map{align[it].best(i,prefix)}.sortedBy{it.first}.take(2)}
            val scores=groups.map{it.map{p->p.first}.average()}
            return scores.indices.mapNotNull{c->val d=scores[c];if(!d.isFinite())null else {val other=scores.filterIndexed{j,_->j!=c}.minOrNull()?:Double.POSITIVE_INFINITY;val margin=if(other.isFinite())other-d else -1.0;val coverage=groups[c].minOf{it.second};Candidate(c,d,margin,coverage,i,margin>=.15&&d<=.70&&coverage>=.65)}}.sortedBy{it.distance}
        }
        query.rows.forEachIndexed{idx,r->val i=idx+1;val x=norm(r);align.forEach{it.step(x,i)}
            if(i>=12&&early==null){val best=rank(i,true).firstOrNull();streak=if(best?.label==0&&best.proposal)streak+1 else 0;if(streak>=3)early=best}
        }
        return rank(query.rows.size,false).firstOrNull() to early
    }
}
