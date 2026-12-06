package expo.modules.tisvikesafety

import java.io.Reader
import kotlin.math.*

/** Exact portable Inzwi V1 feature extraction and trained MLP. No Android dependencies. */
class InzwiModel(reader: Reader) {
  companion object {
    val labels = listOf("Tisvike", "Ndinoda kuenda kumba", "Nditsvagire mota", "Hongu", "Kanzura")
  }
  private val values = reader.readText().trim().split(Regex("\\s+")).map { it.toDouble() }.toDoubleArray()
  init { require(values.size == 97*2 + 97*32 + 32 + 32*5 + 5 + 24*257 && values.all { it.isFinite() }) }
  private var offset = 0
  private fun take(n:Int) = values.copyOfRange(offset,offset+n).also { offset+=n }
  private val mean=take(97); private val scale=take(97)
  private val w0=take(97*32); private val b0=take(32)
  private val w1=take(32*5); private val b1=take(5)
  private val mel=take(24*257)
  private val window=DoubleArray(400){.5-.5*cos(2*PI*it/399)}
  private val basis=Array(12){j->DoubleArray(24){k->sqrt(2.0/24)*cos(PI*(k+.5)*(j+1)/24)}}
  private fun fft(r:DoubleArray,i:DoubleArray) {
    var j=0
    for(k in 1 until 512){var bit=256;while(j and bit !=0){j=j xor bit;bit=bit shr 1};j=j xor bit;if(k<j){val t=r[k];r[k]=r[j];r[j]=t}}
    var len=2
    while(len<=512){val angle=-2*PI/len;val cr=cos(angle);val ci=sin(angle)
      for(base in 0 until 512 step len){var wr=1.0;var wi=0.0
        for(k in base until base+len/2){val q=k+len/2;val tr=wr*r[q]-wi*i[q];val ti=wr*i[q]+wi*r[q];r[q]=r[k]-tr;i[q]=i[k]-ti;r[k]+=tr;i[k]+=ti;val nr=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=nr}
      };len*=2
    }
  }
  fun features(pcm:ShortArray):DoubleArray {
    require(pcm.size in 400..96000)
    val y=DoubleArray(pcm.size){k->(pcm[k].toDouble()-if(k==0)0.0 else .97*pcm[k-1])/32768.0}
    val frames=(y.size-400)/160+1
    val c=Array(frames){DoubleArray(12)}
    val r=DoubleArray(512);val im=DoubleArray(512);val power=DoubleArray(257);val logs=DoubleArray(24)
    for(f in 0 until frames){r.fill(0.0);im.fill(0.0);for(k in 0 until 400)r[k]=y[f*160+k]*window[k];fft(r,im)
      for(k in 0..256)power[k]=r[k]*r[k]+im[k]*im[k]
      for(m in 0 until 24){var s=0.0;for(k in 0..256)s+=power[k]*mel[m*257+k];logs[m]=ln(max(s,1e-12))}
      for(j in 0 until 12){var s=0.0;for(k in 0 until 24)s+=basis[j][k]*logs[k];c[f][j]=s}
    }
    for(j in 0 until 12){var m=0.0;for(f in 0 until frames)m+=c[f][j];m/=frames;var v=0.0;for(f in 0 until frames)v+=(c[f][j]-m).pow(2);val sd=sqrt(v/frames)+1e-5;for(f in 0 until frames)c[f][j]=(c[f][j]-m)/sd}
    val x=DoubleArray(97)
    for(b in 0 until 8)for(k in 0 until 4){val t=(b*4+k)*(frames-1)/31.0;val a=floor(t).toInt();val z=min(a+1,frames-1);val fraction=t-a;for(j in 0 until 12)x[b*12+j]+=((1-fraction)*c[a][j]+fraction*c[z][j])/4}
    x[96]=ln(pcm.size/16000.0);return x
  }
  fun predict(pcm:ShortArray):DoubleArray {
    val x=features(pcm);val h=b0.copyOf();for(j in 0 until 32){for(k in 0 until 97)h[j]+=(x[k]-mean[k])/scale[k]*w0[k*32+j];h[j]=max(0.0,h[j])}
    val out=b1.copyOf();for(j in 0 until 5)for(k in 0 until 32)out[j]+=h[k]*w1[k*5+j]
    val mx=out.maxOrNull()!!;for(j in out.indices)out[j]=exp(out[j]-mx);val s=out.sum();return out.map{it/s}.toDoubleArray()
  }
}
