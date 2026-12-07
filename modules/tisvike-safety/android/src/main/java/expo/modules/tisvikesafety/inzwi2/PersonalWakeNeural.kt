package expo.modules.tisvikesafety.inzwi2

import kotlin.math.*
import kotlin.random.Random
import expo.modules.tisvikesafety.inzwi2.PersonalVoiceCore as Core

/** Small per-profile prefix classifier. Scores are not calibrated probabilities.
 * Training uses only local enrolment examples. No stored or downloaded weights. */
class PersonalWakeNeural private constructor(private val mu:DoubleArray,private val sd:DoubleArray,private val w:DoubleArray,private val b:DoubleArray,private val v:DoubleArray,private var bias:Double){
 companion object {
  const val DIM=105;const val HIDDEN=12;const val THRESHOLD=.85
  private fun sigmoid(x:Double)=1.0/(1.0+exp(-x.coerceIn(-35.0,35.0)))
  fun summary(rows:List<DoubleArray>):DoubleArray {
   require(rows.size in 12..167&&rows.all{it.size==26&&it.all{v->v.isFinite()}})
   val x=DoubleArray(DIM)
   for(k in 0..3){val a=k*rows.size/4;val z=(k+1)*rows.size/4;for(i in a until z)for(j in 0..25)x[k*26+j]+=rows[i][j]/(z-a)}
   x[104]=ln(rows.size.toDouble());return x
  }
  fun fit(examples:List<Core.Example>,cancelled:()->Boolean={false}):PersonalWakeNeural {
   Core.validate(examples);require(Core.complete(examples))
   val data=ArrayList<Pair<DoubleArray,Int>>()
   for(e in examples){val positive=e.label==0;val portions=if(positive)listOf(.65,.80,1.0) else listOf(.25,.50,.65,.80,1.0)
    for(n in portions.map{ceil(e.rows.size*it).toInt()}.distinct().filter{it>=12})data.add(summary(e.rows.take(n)) to if(positive)1 else 0)
   }
   val pos=data.count{it.second==1};val neg=data.size-pos;require(pos>=6&&neg>=12){"Not enough usable prefix examples"}
   val mu=DoubleArray(DIM){j->data.sumOf{it.first[j]}/data.size};val sd=DoubleArray(DIM){j->sqrt(data.sumOf{(it.first[j]-mu[j]).pow(2)}/data.size).coerceAtLeast(.1)}
   val x=data.map{(r,y)->DoubleArray(DIM){j->((r[j]-mu[j])/sd[j]).coerceIn(-5.0,5.0)} to y}
   val rng=Random(8271);val w=DoubleArray(HIDDEN*DIM){rng.nextDouble(-.1,.1)};val b=DoubleArray(HIDDEN);val v=DoubleArray(HIDDEN){rng.nextDouble(-.1,.1)};var bias=0.0
   repeat(100){epoch->check(!cancelled()){"Training stopped"};val gw=DoubleArray(w.size);val gb=DoubleArray(HIDDEN);val gv=DoubleArray(HIDDEN);var gBias=0.0
    for((r,y) in x){val h=DoubleArray(HIDDEN){k->tanh(b[k]+(0 until DIM).sumOf{j->w[k*DIM+j]*r[j]})};val p=sigmoid(bias+h.indices.sumOf{v[it]*h[it]});val err=(p-y)*(.5/if(y==1)pos else neg);gBias+=err
     for(k in h.indices){gv[k]+=err*h[k];val dh=err*v[k]*(1-h[k]*h[k]);gb[k]+=dh;for(j in 0 until DIM)gw[k*DIM+j]+=dh*r[j]}
    }
    val lr=.12/(1+epoch*.01);for(j in w.indices)w[j]-=lr*(gw[j]+.003*w[j]);for(k in b.indices){b[k]-=lr*gb[k];v[k]-=lr*(gv[k]+.003*v[k])};bias-=lr*gBias
   }
   return PersonalWakeNeural(mu,sd,w,b,v,bias)
  }
 }
 fun score(rows:List<DoubleArray>):Double {val raw=summary(rows);val x=DoubleArray(DIM){j->((raw[j]-mu[j])/sd[j]).coerceIn(-5.0,5.0)};return sigmoid(bias+(0 until HIDDEN).sumOf{k->v[k]*tanh(b[k]+(0 until DIM).sumOf{j->w[k*DIM+j]*x[j]})})}
 fun clear(){mu.fill(0.0);sd.fill(1.0);w.fill(0.0);b.fill(0.0);v.fill(0.0);bias=0.0}
}
