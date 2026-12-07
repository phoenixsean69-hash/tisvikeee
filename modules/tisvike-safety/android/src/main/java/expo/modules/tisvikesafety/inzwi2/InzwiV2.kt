package expo.modules.tisvikesafety.inzwi2

import kotlin.math.*
import java.io.InputStream
import java.util.Scanner
import java.util.Locale

/** Research-only wake proposals. No Android APIs, recording, storage or actions. */
object InzwiV2 {
    const val DIM = 26
    const val MAX_ROWS = 200
    data class Frame(val end: Int, val cep: DoubleArray, val delta: DoubleArray, val energy: Double)
    data class Step(val row: Int, val logistic: Double, val distance: Double, val margin: Double,
                    val coverage: Double, val head: Double, val energy: Double, val variation: Double,
                    val neuralEvent: Boolean, val binaryEvent: Boolean, val wakeEvent: Boolean)

    /** I02 causal PCM features, retaining fewer than 400 samples between calls. */
    class Features {
        private var buf = DoubleArray(0)
        private var before = 0.0
        private var offset = 0
        private var last: DoubleArray? = null
        private val window = DoubleArray(400) { .5-.5*cos(2*PI*it/399) }
        private val windowPower = window.sumOf { it*it }
        private fun mel(f: Double) = 2595*log10(1+f/700)
        private val edges = DoubleArray(42) { 700*(10.0.pow((mel(50.0)+(mel(7600.0)-mel(50.0))*it/41)/2595)-1) }
        private val bank = Array(40) { m -> DoubleArray(257) { k ->
            val f = k*16000.0/512
            max(0.0,min((f-edges[m])/(edges[m+1]-edges[m]),(edges[m+2]-f)/(edges[m+2]-edges[m+1])))
        }.let { a -> val s=a.sum(); DoubleArray(a.size){a[it]/s} } }
        private val dct = Array(13){j->DoubleArray(40){k->sqrt(2.0/40)*cos(PI*(j+1)*(k+.5)/40)}}
        fun reset(){buf=DoubleArray(0);before=0.0;offset=0;last=null}
        fun retained()=buf.size
        private fun fft(r:DoubleArray,im:DoubleArray){
            var j=0
            for(k in 1 until 512){var bit=256;while((j and bit)!=0){j=j xor bit;bit=bit shr 1};j=j xor bit;if(k<j){val t=r[k];r[k]=r[j];r[j]=t}}
            var n=2
            while(n<=512){val a=-2*PI/n;val cr=cos(a);val ci=sin(a)
                for(b in 0 until 512 step n){var wr=1.0;var wi=0.0
                    for(k in b until b+n/2){val q=k+n/2;val tr=wr*r[q]-wi*im[q];val ti=wr*im[q]+wi*r[q];r[q]=r[k]-tr;im[q]=im[k]-ti;r[k]+=tr;im[k]+=ti;val nr=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=nr}}
                n*=2
            }
        }
        fun feed(pcm:ShortArray):List<Frame>{
            require(pcm.size<=16000){"Feed at most one second per call"}
            val a=buf+DoubleArray(pcm.size){pcm[it]/32768.0};val out=ArrayList<Frame>();var start=0
            while(start+400<=a.size){val r=DoubleArray(512);val im=DoubleArray(512);var power=0.0
                for(k in 0 until 400){val q=start+k;val v=a[q];power+=v*v;r[k]=(v-.97*(if(q==0)before else a[q-1]))*window[k]}
                fft(r,im);val p=DoubleArray(257){(r[it]*r[it]+im[it]*im[it])/windowPower}
                val l=DoubleArray(40){m->ln(max(1e-12,p.indices.sumOf{p[it]*bank[m][it]}))}
                val c=DoubleArray(13){j->l.indices.sumOf{l[it]*dct[j][it]}}
                val d=DoubleArray(13){j->last?.let{c[j]-it[j]}?:0.0};last=c
                // Python I02 emits float32; preserve the same quantisation.
                out.add(Frame(offset+start+400,c.map{it.toFloat().toDouble()}.toDoubleArray(),d.map{it.toFloat().toDouble()}.toDoubleArray(),(10*log10(max(1e-12,power/400))).toFloat().toDouble()))
                start+=160
            }
            if(start>0)before=a[start-1];buf=a.copyOfRange(start,a.size);offset+=start;return out
        }
    }
    private fun mean(a:DoubleArray)=a.average()
    private fun pct(a:DoubleArray,p:Double):Double{val b=a.sortedArray();val t=(b.size-1)*p;val i=floor(t).toInt();return b[i]+(b[min(i+1,b.lastIndex)]-b[i])*(t-i)}
    private fun dot(a:DoubleArray,b:DoubleArray)=a.indices.sumOf{a[it]*b[it]}
    private fun gelu(x:Double):Double { // erf approximation, absolute error < 1.5e-7
        val z=x/sqrt(2.0);val t=1/(1+.3275911*abs(z));val e=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*exp(-z*z)
        return .5*x*(1+if(z<0)-e else e)
    }
    class Profile(input:InputStream){
        private val s=Scanner(input).useLocale(Locale.US)
        private fun vec(n:Int)=DoubleArray(n){s.nextDouble().also{require(it.isFinite()&&abs(it)<1e8)}}
        private fun scalar()=vec(1)[0]
        internal val mu:DoubleArray; internal val sd:DoubleArray
        internal val nm:DoubleArray; internal val ns:DoubleArray; internal val w:DoubleArray; internal val bias:Double
        internal val a:Array<DoubleArray>; internal val ab:DoubleArray; internal val b:Array<DoubleArray>; internal val bb:DoubleArray
        internal val h:Array<DoubleArray>; internal val hb:DoubleArray; internal val refs:List<Pair<Int,Array<DoubleArray>>>
        init {try{require(s.next()=="INZWI_I09_V1");mu=vec(26);sd=vec(26);nm=vec(131);ns=vec(131);require(sd.all{it>0}&&ns.all{it>0});w=vec(131);bias=scalar()
            a=Array(32){vec(26*5)};ab=vec(32);b=Array(24){vec(32*3)};bb=vec(24);h=Array(5){vec(24)};hb=vec(5)
            val count=s.nextInt();require(count in 10..60);refs=List(count){val label=s.nextInt();val rows=s.nextInt();require(label in 0..4&&rows in 1..MAX_ROWS);label to Array(rows){vec(24)}}
            require((0..4).all{label->refs.count{it.first==label}>=2});require(!s.hasNext())
        }finally{s.close()}}
    }
    private class Align(val label:Int,val y:Array<DoubleArray>){
        var row=DoubleArray(y.size+1){if(it==0)0.0 else Double.POSITIVE_INFINITY}
        fun feed(x:DoubleArray,i:Int):Pair<Double,Double>{val next=DoubleArray(y.size+1){Double.POSITIVE_INFINITY}
            for(j in max(1,(i+1)/2)..min(y.size,2*i)){val c=x.indices.sumOf{(x[it]-y[j-1][it]).pow(2)}/24;next[j]=minOf(row[j]+c,next[j-1]+c,row[j-1]+2*c)};row=next
            var best=Double.POSITIVE_INFINITY;var end=0
            for(j in max(1,ceil(y.size*(if(label==4).65 else .25)).toInt())..y.size){val d=sqrt(row[j]/(i+j));if(d<best){best=d;end=j}}
            return best to end.toDouble()/y.size
        }
    }
    class Engine(private val p:Profile){
        private var refs=p.refs.map{Align(it.first,it.second)};private val rows=ArrayList<DoubleArray>();private val conv=ArrayList<DoubleArray>();private val energies=ArrayList<Double>();private val pending=ArrayList<Frame>();private val zsum=DoubleArray(24)
        private var aStreak=0;private var bStreak=0;private var aLatch=false;private var bLatch=false;private var fired=false
        fun reset(){refs=p.refs.map{Align(it.first,it.second)};rows.clear();conv.clear();energies.clear();pending.clear();zsum.fill(0.0);aStreak=0;bStreak=0;aLatch=false;bLatch=false;fired=false}
        /** One externally segmented candidate only. Never carry latches across candidates. */
        fun feed(frame:Frame):Step?{require(frame.cep.size==13&&frame.delta.size==13&&frame.cep.all{it.isFinite()}&&frame.delta.all{it.isFinite()}&&frame.energy.isFinite());require(rows.size<MAX_ROWS){"Candidate limit; reset required"};pending.add(frame);if(pending.size<3)return null
            val x=DoubleArray(26){j->val v=pending.map{if(j<13)it.cep[j] else it.delta[j-13]};val raw=((v[0].toFloat()+v[1].toFloat()+v[2].toFloat())/3f).toDouble();((raw-p.mu[j])/p.sd[j])*(if(j>=13).5 else 1.0)}
            energies.addAll(pending.map{it.energy});pending.clear();rows.add(x);val n=rows.size
            val aa=DoubleArray(32){o->var v=p.ab[o];for(c in 0 until 26)for(k in 0..4){val q=n-5+k;if(q>=0)v+=p.a[o][c*5+k]*rows[q][c].toFloat().toDouble()};gelu(v).toFloat().toDouble()};conv.add(aa)
            val z=DoubleArray(24){o->var v=p.bb[o];for(c in 0 until 32)for(k in 0..2){val q=n-5+2*k;if(q>=0)v+=p.b[o][c*3+k]*conv[q][c]};v.toFloat().toDouble()};val norm=max(1e-8,sqrt(dot(z,z)));for(j in z.indices){z[j]=z[j]/norm*sqrt(24.0);zsum[j]+=z[j]}
            val logits=DoubleArray(5){j->dot(p.h[j],zsum)/n+p.hb[j]};val head=logits[4]-logits.take(4).maxOrNull()!!
            val by=Array(5){ArrayList<Pair<Double,Double>>()};for(r in refs)by[r.label].add(r.feed(z,n));val best=by.map{it.sortedWith(compareBy<Pair<Double,Double>>{it.first}.thenBy{it.second}).take(2)}
            val d=best[4].map{it.first}.average();val cov=best[4].minOf{it.second};val other=best.take(4).minOf{it.map{p->p.first}.average()};val margin=if(d.isFinite()&&other.isFinite())other-d else Double.NEGATIVE_INFINITY
            val e=energies.takeLast(30).toDoubleArray();val energy=pct(e,.5);val variation=pct(e,.9)-pct(e,.1)
            var score=Double.NaN
            if(n>=12){val summary=DoubleArray(131);var start=0;for(k in 0..3){val length=n/4+if(k<n%4)1 else 0;for(j in 0 until 26)summary[k*26+j]=(start until start+length).sumOf{rows[it][j]}/length;start+=length};for(j in 0 until 26){val m=rows.sumOf{it[j]}/n;summary[104+j]=sqrt(rows.sumOf{(it[j]-m).pow(2)}/n)};summary[130]=ln(n/33.3333333333);val l=p.bias+summary.indices.sumOf{p.w[it]*(summary[it]-p.nm[it])/p.ns[it]};score=if(l>=0)1/(1+exp(-l)) else exp(l)/(1+exp(l))}
            val quality=energy>=-48&&variation>=2.5
            val neural=n>=12&&quality&&head>=0&&d<=.75&&margin>=.18&&cov>=.65
            val binary=n>=12&&quality&&score>=.9
            aStreak=if(neural)aStreak+1 else 0;bStreak=if(binary)bStreak+1 else 0
            val ae=!aLatch&&aStreak>=3;val be=!bLatch&&bStreak>=3;aLatch=aLatch||ae;bLatch=bLatch||be
            val wake=aLatch&&bLatch&&!fired;fired=fired||wake
            return Step(n,score,d,margin,cov,head,energy,variation,ae,be,wake)
        }
    }
}
