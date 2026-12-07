package expo.modules.tisvikesafety.inzwi2
import kotlin.math.*
import java.util.ArrayDeque
import expo.modules.tisvikesafety.inzwi2.PersonalVoiceCore as Core

/** Experimental streaming wake proposals; no external actions. */
class PersonalWakeMatcher(examples:List<Core.Example>){
 init{Core.validate(examples);require(Core.complete(examples)){"Finish voice enrolment first"}}
 private val all=examples.flatMap{it.rows.asList()}
 private val mu=DoubleArray(26){j->all.map{it[j]}.average()}
 private val sd=DoubleArray(26){j->sqrt(all.map{(it[j]-mu[j]).pow(2)}.average()).coerceAtLeast(.2)}
 private fun norm(r:DoubleArray)=DoubleArray(26){j->(r[j]-mu[j])/sd[j]*(if(j>=13).5 else 1.0)}
 private class Align(val label:Int,val y:Array<DoubleArray>){
  private var d=DoubleArray(y.size+1){if(it==0)0.0 else Double.POSITIVE_INFINITY}
  fun reset(){d.fill(Double.POSITIVE_INFINITY);d[0]=0.0}
  fun step(x:DoubleArray,i:Int):Pair<Double,Double>{val n=DoubleArray(d.size){Double.POSITIVE_INFINITY}
   for(j in max(1,(i+1)/2)..min(y.size,i*2)){var cost=0.0;for(k in 0..25){val v=x[k]-y[j-1][k];cost+=v*v};cost/=26;n[j]=minOf(d[j]+cost,n[j-1]+cost,d[j-1]+2*cost)};d=n
   var best=Double.POSITIVE_INFINITY;var end=0
   for(j in max(1,ceil(y.size*(if(label==0).65 else .25)).toInt())..y.size){val v=sqrt(d[j]/(i+j));if(v<best){best=v;end=j}}
   return best to end.toDouble()/y.size
  }
 }
 private val refs=examples.map{Align(it.label,it.rows.map(::norm).toTypedArray())}
 var distance=-1.0;private set
 var margin=-1.0;private set
 var coverage=0.0;private set
 var quality=false;private set
 var rows=0;private set
 private var i=0;private var streak=0;private var fired=false;private val energies=ArrayDeque<Double>()
 fun reset(){refs.forEach{it.reset()};i=0;streak=0;fired=false;energies.clear()}
 fun step(row:DoubleArray,energy:Double,voiced:Boolean=true):Core.Candidate?{
  require(row.size==26&&row.all{it.isFinite()}&&energy.isFinite());if(i>=167)return null
  i++;energies.addLast(energy);if(energies.size>10)energies.removeFirst()
  val x=norm(row);val by=Array(5){ArrayList<Pair<Double,Double>>()};for(r in refs)by[r.label].add(r.step(x,i))
  val best=by.map{it.sortedBy{p->p.first}.take(2)};val d=best[0].map{it.first}.average();val cov=best[0].minOf{it.second}
  val other=best.drop(1).map{it.map{p->p.first}.average()}.filter{it.isFinite()}.minOrNull()
  val margin=if(other!=null&&d.isFinite())other-d else -1.0
  val quality=energies.size>=10&&energies.average()>=-48&&(energies.maxOrNull()!!-energies.minOrNull()!!)>=2.5
  this.distance=if(d.isFinite())d else -1.0;this.margin=margin;this.coverage=cov;this.quality=quality;this.rows=i
  val ok=voiced&&i>=12&&quality&&d<=.70&&margin>=.15&&cov>=.65
  streak=if(ok)streak+1 else 0
  if(fired||streak<3)return null;fired=true;return Core.Candidate(0,d,margin,cov,i,true)
 }
}
class PersonalVoiceStream(examples:List<Core.Example>,private val neural:PersonalWakeNeural?=null){
 private val prefix=ArrayList<DoubleArray>();private var neuralStreak=0
 var consensusWakes=0;private set
 var lastNeuralScore=-1.0;private set
 var lastConsensus=false;private set
 private val match=PersonalWakeMatcher(examples);private val utterance=ShortArray(Core.MAX_SAMPLES);private var used=0;private var completed:Pair<Int,ShortArray>?=null
 private fun append(p:ShortArray){if(used+p.size<=utterance.size){p.copyInto(utterance,used);used+=p.size}}
 fun takeCompleted():Pair<Int,ShortArray>?{val result=completed;completed=null;return result}
 private fun finishUtterance(){completed?.second?.fill(0);completed=if(used>=8000)candidates to utterance.copyOf(used) else null}
 private val features=InzwiV2.Features();private val pending=ArrayList<InzwiV2.Frame>()
 private val pre=ArrayDeque<ShortArray>();private var noise=100.0;private var loud=0;private var quiet=0;private var blocks=0;private var active=false;private var blocked=false
 var processed=0L;private set
 var candidates=0;private set
 var peakRms=0.0;private set
 var rmsNow=0.0;private set
 var voicedBlocks=0;private set
 var diagnosticDistance=-1.0;private set
 var diagnosticMargin=-1.0;private set
 var diagnosticCoverage=0.0;private set
 var diagnosticQuality=false;private set
 var diagnosticRows=0;private set
 var diagnosticNeural=-1.0;private set
 var neuralPeak=-1.0;private set
 fun diagnostics():Map<String,Any> = mapOf("micRms" to rmsNow,"peakRms" to peakRms,"voicedBlocks" to voicedBlocks,"vadThreshold" to max(300.0,noise*3.0),"matchDistance" to diagnosticDistance,"matchMargin" to diagnosticMargin,"matchCoverage" to diagnosticCoverage,"matchQuality" to diagnosticQuality,"matchRows" to diagnosticRows,"currentNeural" to diagnosticNeural,"neuralPeak" to neuralPeak)
 private fun clear(){utterance.fill(0);used=0;pre.forEach{it.fill(0)};pre.clear();features.reset();pending.clear();prefix.forEach{it.fill(0.0)};prefix.clear();neuralStreak=0;match.reset();loud=0;quiet=0;blocks=0;active=false}
 fun reset(){completed?.second?.fill(0);completed=null;clear();blocked=false;noise=100.0;processed=0;candidates=0;consensusWakes=0;lastNeuralScore=-1.0;lastConsensus=false;peakRms=0.0;rmsNow=0.0;voicedBlocks=0;diagnosticDistance=-1.0;diagnosticMargin=-1.0;diagnosticCoverage=0.0;diagnosticQuality=false;diagnosticRows=0;diagnosticNeural=-1.0;neuralPeak=-1.0}
 private fun consume(pcm:ShortArray,voiced:Boolean):Core.Candidate?{var event:Core.Candidate?=null;for(f in features.feed(pcm)){pending.add(f);if(pending.size==3){val row=DoubleArray(26){j->pending.map{if(j<13)it.cep[j] else it.delta[j-13]}.average()};val e=pending.map{it.energy}.average();pending.clear();if(prefix.size<167)prefix.add(row);val score=if(neural!=null&&prefix.size>=12)neural.score(prefix) else -1.0;neuralStreak=if(voiced&&score>=PersonalWakeNeural.THRESHOLD)neuralStreak+1 else 0;val hit=match.step(row,e,voiced);if(score>=0){diagnosticNeural=score;neuralPeak=max(neuralPeak,score)};diagnosticRows=match.rows;diagnosticDistance=match.distance;diagnosticMargin=match.margin;diagnosticCoverage=match.coverage;diagnosticQuality=match.quality;if(hit!=null){lastNeuralScore=score;lastConsensus=neuralStreak>=3;if(lastConsensus)consensusWakes++;event=hit}}};return event}
 fun feed(pcm:ShortArray):Core.Candidate?{
  require(pcm.size==320);processed+=320;val rms=sqrt(pcm.sumOf{it.toDouble()*it}/320);val speech=rms>max(300.0,noise*3.0);rmsNow=rms;peakRms=max(peakRms,rms);if(speech)voicedBlocks++
  if(blocked){quiet=if(speech)0 else quiet+1;if(quiet>=25){clear();blocked=false};return null}
  if(pcm.count{abs(it.toInt())>=32760}>3){clear();blocked=true;return null}
  if(!active){if(!speech)noise=.98*noise+.02*rms;pre.addLast(pcm.copyOf());if(pre.size>6)pre.removeFirst().fill(0);loud=if(speech)loud+1 else 0;if(loud<3)return null
   active=true;candidates++;for(p in pre){append(p);consume(p,false);p.fill(0)};blocks=pre.size;pre.clear();return null}
  blocks++;append(pcm);quiet=if(speech)0 else quiet+1;if(blocks>=250){clear();blocked=true;return null};if(quiet>=25){finishUtterance();clear();return null};return consume(pcm,speech)
 }
}
