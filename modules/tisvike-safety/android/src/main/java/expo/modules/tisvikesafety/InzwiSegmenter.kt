package expo.modules.tisvikesafety

import kotlin.math.*

/** Simple energy endpointing; microphone conditions must be evaluated on device. */
class InzwiSegmenter {
  private val pre=java.util.ArrayDeque<ShortArray>()
  private val frames=ArrayList<ShortArray>()
  private var active=false;private var loud=0;private var quiet=0;private var noise=100.0;private var overflow=false
  fun reset(){pre.clear();frames.clear();active=false;loud=0;quiet=0;noise=100.0;overflow=false}
  fun feed(data:ShortArray):ShortArray?{
    val rms=sqrt(data.sumOf{it.toDouble()*it}/data.size);val speech=rms>max(300.0,noise*3.0)
    if(overflow){if(!speech)quiet++ else quiet=0;if(quiet>=60)reset();return null}
    if(!active){if(!speech)noise=.98*noise+.02*rms;pre.addLast(data.copyOf());if(pre.size>13)pre.removeFirst();loud=if(speech)loud+1 else 0;if(loud>=3){active=true;frames.addAll(pre);pre.clear();quiet=0};return null}
    frames.add(data.copyOf());quiet=if(speech)0 else quiet+1
    if(frames.size>=300&&quiet<60){frames.clear();overflow=true;quiet=0;return null}
    if(quiet<60)return null
    val keep=(frames.size-quiet+10).coerceAtMost(frames.size);val result=if(keep>=18&&keep<=300)ShortArray(keep*320).also{out->for(k in 0 until keep)frames[k].copyInto(out,k*320)}else null
    reset();return result
  }
}
