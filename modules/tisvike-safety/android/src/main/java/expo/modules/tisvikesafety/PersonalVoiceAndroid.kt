package expo.modules.tisvikesafety

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import expo.modules.tisvikesafety.inzwi2.PersonalVoiceCore as Core
import java.io.*
import expo.modules.tisvikesafety.inzwi2.PersonalVoiceStream
import expo.modules.tisvikesafety.inzwi2.PersonalWakeNeural
import expo.modules.tisvikesafety.inzwi2.PersonalRideDialogue
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlin.math.min

/** No network or dispatch. Bounded foreground or explicitly armed microphone service. */
object PersonalVoiceAndroid {
    private val gate=Any()
    @Volatile private var epoch=0L
    @Volatile private var busy=false
    private fun ownerId(owner:String):String {require(owner.matches(Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,35}")));return MessageDigest.getInstance("SHA-256").digest(owner.toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it.toInt() and 255)}}
    private fun alias(owner:String)="tisvike.inzwi.personal.v1."+ownerId(owner)
    private fun file(c:Context,owner:String)=AtomicFile(File(c.noBackupFilesDir,"inzwi-personal-"+ownerId(owner)+".bin"))
    private fun store()=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
    private fun key(owner:String,create:Boolean):SecretKey {
        val old=store().getKey(alias(owner),null) as? SecretKey
        if(old!=null)return old
        check(create){"Voice profile key unavailable. Delete profile to enrol again."}
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{init(KeyGenParameterSpec.Builder(alias(owner),KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())}.generateKey()
    }
    private fun load(c:Context,owner:String):List<Core.Example>{
        val f=file(c,owner);if(!f.baseFile.exists())return emptyList()
        val raw=f.readFully();require(raw.size in 29..1200000){"Invalid profile size"}
        val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(owner,false),GCMParameterSpec(128,raw.copyOfRange(0,12)));cipher.updateAAD(alias(owner).toByteArray())
        val clear=cipher.doFinal(raw.copyOfRange(12,raw.size))
        try{return DataInputStream(ByteArrayInputStream(clear)).use{d->require(d.readUTF()=="INZWI_PERSONAL_1");val n=d.readInt();require(n in 0..30);List(n){val l=d.readInt();val h=d.readUTF();val r=d.readInt();require(r in 8..167);Core.Example(l,h,Array(r){DoubleArray(26){d.readFloat().toDouble()}})}.also{require(d.available()==0);Core.validate(it)}}}finally{clear.fill(0)}
    }
    private fun save(c:Context,owner:String,examples:List<Core.Example>){
        Core.validate(examples);val buf=ByteArrayOutputStream();DataOutputStream(buf).use{d->d.writeUTF("INZWI_PERSONAL_1");d.writeInt(examples.size);for(e in examples){d.writeInt(e.label);d.writeUTF(e.hash);d.writeInt(e.rows.size);for(r in e.rows)for(v in r)d.writeFloat(v.toFloat())}}
        val clear=buf.toByteArray();val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key(owner,true));cipher.updateAAD(alias(owner).toByteArray());val bytes=try{cipher.iv+cipher.doFinal(clear)}finally{clear.fill(0)}
        check(cipher.iv.size==12);val f=file(c,owner);val stream=f.startWrite();try{stream.write(bytes);f.finishWrite(stream)}catch(e:Exception){f.failWrite(stream);throw e}
    }
    private fun status(e:List<Core.Example>)=mapOf("counts" to (0..4).map{l->e.count{it.label==l}},"ready" to Core.complete(e))
    fun info(c:Context,owner:String)=synchronized(gate){status(load(c,owner))}
    private var streamOwner=""
    private var lockedStream=false
    fun isBusy()=busy
    fun cancelForeground(){synchronized(gate){if(!lockedStream)cancel()}}
    fun cancelLocked(){synchronized(gate){if(lockedStream)cancel()}}
    private var streamState:Map<String,Any> = mapOf("status" to "idle", "active" to false)
    fun cancel(){synchronized(gate){epoch++;streamOwner="";streamState=mapOf("status" to "stopped","active" to false)}}
    fun streamStatus(owner:String):Map<String,Any> = synchronized(gate){if(owner==streamOwner)streamState else mapOf("status" to "idle","active" to false)}
    fun startStream(c:Context,a:Activity,owner:String):Boolean {
        ownerId(owner);check(allowed(c,a,owner)){"Keep Tisvike visible, allow the microphone, and stop other listening sessions"}
        check(!PersonalLockedService.active()){ "Stop locked-screen listening first" }
        return runStream(c,owner,30000L,false){allowed(c,a,owner)}
    }
    fun startLockedStream(c:Context,owner:String,validSession:()->Boolean):Boolean = runStream(c,owner,600000L,true,validSession)
    private fun runStream(c:Context,owner:String,duration:Long,locked:Boolean,allowedSession:()->Boolean):Boolean {
        val (ticket,examples)=synchronized(gate){check(locked==PersonalLockedService.active()){ "Listening session changed" };check(!busy){"Microphone already active"};val e=load(c,owner);check(Core.complete(e)){"Enrol every phrase first"};busy=true;lockedStream=locked;streamOwner=owner;streamState=mapOf("status" to "starting","active" to true,"wakes" to 0);(++epoch) to e}
        try{Thread({
            var rec:AudioRecord?=null;val pcm=ShortArray(320);var stream:PersonalVoiceStream?=null;var model:PersonalWakeNeural?=null;var neuralAvailable=false;var wakes=0;var lastMs=0;var distance=-1.0;var margin=-1.0;var coverage=0.0;var failure="";var completedCount=0;var lastCompleted="";var completedDistance=-1.0;var completedMargin=-1.0;var completedAccepted=false;var completedError=""
            fun valid()=ticket==epoch&&allowedSession()
            try{
                val fitted=try{PersonalWakeNeural.fit(examples){!valid()}}catch(e:IllegalArgumentException){null};model=fitted;neuralAvailable=fitted!=null
                val engine=PersonalVoiceStream(examples,fitted);val dialogue=PersonalRideDialogue();stream=engine;check(valid()){ "Listening stopped" }
                val size=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);check(size>0){"Microphone buffer unavailable"}
                val reader=AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,maxOf(size,6400));rec=reader;check(reader.state==AudioRecord.STATE_INITIALIZED){"Microphone unavailable"};check(valid()){ "Listening stopped" };reader.startRecording();check(reader.recordingState==AudioRecord.RECORDSTATE_RECORDING){"Microphone did not start"}
                val deadline=android.os.SystemClock.elapsedRealtime()+duration;var lastUpdate=0L
                while(valid()&&android.os.SystemClock.elapsedRealtime()<deadline){
                    var got=0;while(got<pcm.size&&valid()&&android.os.SystemClock.elapsedRealtime()<deadline){val n=reader.read(pcm,got,pcm.size-got,AudioRecord.READ_NON_BLOCKING);check(n>=0){"Microphone read failed"};if(n==0)Thread.sleep(5L) else got+=n};if(got!=pcm.size||!valid())break
                    val hit=engine.feed(pcm);if(hit!=null){wakes++;lastMs=(hit.step-1)*30+45;distance=hit.distance;margin=hit.margin;coverage=hit.coverage}
                    val now=android.os.SystemClock.elapsedRealtime();if(hit!=null)dialogue.wake(now,engine.candidates,engine.lastConsensus)
                    val finished=engine.takeCompleted()
                    if(finished!=null){try{if(valid()){
                        completedCount++;lastCompleted="";completedDistance=-1.0;completedMargin=-1.0;completedAccepted=false;completedError=""
                        val query=try{Core.make(0,finished.second)}catch(e:IllegalArgumentException){completedError=e.message.orEmpty().take(120);null}
                        if(query!=null){try{val candidate=try{Core.inspect(examples,query).first}catch(_:IllegalArgumentException){null};if(candidate!=null&&valid()){lastCompleted=Core.labels[candidate.label];completedDistance=candidate.distance;completedMargin=candidate.margin;completedAccepted=candidate.proposal;if(dialogue.awaiting(now))dialogue.command(android.os.SystemClock.elapsedRealtime(),finished.first,candidate.label,candidate.proposal)}}finally{query.rows.forEach{it.fill(0.0)}}}
                    }}finally{finished.second.fill(0)}}
                    val reportTime=android.os.SystemClock.elapsedRealtime();if(hit!=null||finished!=null||reportTime-lastUpdate>=200){lastUpdate=reportTime;synchronized(gate){if(ticket==epoch)streamState=mapOf("status" to "listening","active" to true,"wakes" to wakes,"elapsedMs" to (engine.processed/16).toDouble(),"candidates" to engine.candidates,"prefixMs" to lastMs,"distance" to distance,"margin" to margin,"coverage" to coverage,"neuralAvailable" to neuralAvailable,"neuralScore" to engine.lastNeuralScore,"consensusWakes" to engine.consensusWakes,"lastConsensus" to engine.lastConsensus)+dialogue.snapshot(reportTime)+engine.diagnostics()+mapOf("completedCount" to completedCount,"completedCandidate" to lastCompleted,"completedDistance" to completedDistance,"completedMargin" to completedMargin,"completedAccepted" to completedAccepted,"completedError" to completedError)}}
                }
            }catch(e:Exception){if(valid())failure=e.message.orEmpty().take(180)}finally{
                try{rec?.stop()}catch(_:Exception){};try{rec?.release()}catch(_:Exception){};pcm.fill(0);stream?.reset();model?.clear();examples.forEach{e->e.rows.forEach{it.fill(0.0)}}
                synchronized(gate){busy=false;lockedStream=false;if(ticket==epoch)streamState=streamState+mapOf("active" to false,"status" to if(failure.isEmpty())"finished" else "failed","error" to failure,"reviewReady" to false,"dialoguePhase" to "wake","rideIntent" to "","lastCommand" to "","dialogueRemainingMs" to 0.0)}
            }
        },"InzwiPersonalStream").start()}catch(e:Exception){synchronized(gate){busy=false;lockedStream=false;if(ticket==epoch)streamState=mapOf("status" to "failed","active" to false)};throw e};return true
    }
    fun delete(c:Context,owner:String):Boolean=synchronized(gate){check(!busy&&!PersonalLockedService.active()){"Stop recording first"};file(c,owner).delete();store().deleteEntry(alias(owner));true}
    private fun allowed(c:Context,a:Activity,owner:String):Boolean= !PersonalLockedService.active() && !a.isFinishing && !a.isDestroyed && a.hasWindowFocus() && c.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED && !c.getSharedPreferences(SafetyMonitorService.PREFS,Context.MODE_PRIVATE).getBoolean("armed",false) && InzwiService.snapshot(owner)["active"]!=true
    fun capture(c:Context,a:Activity,owner:String,label:Int,inspect:Boolean):Map<String,Any>{
        ownerId(owner);require(label in 0..4);check(allowed(c,a,owner)){"Keep Tisvike visible, allow the microphone, and stop other listening sessions"}
        val ticket=synchronized(gate){check(!PersonalLockedService.active()){ "Stop locked-screen listening first" };check(!busy){"Recording already active"};val old=load(c,owner);if(inspect)check(Core.complete(old)){"Enrol every phrase first"} else check(old.count{it.label==label}<Core.REQUIRED){"Phrase already enrolled"};busy=true;++epoch}
        val pcm=ShortArray(Core.MAX_SAMPLES);var rec:AudioRecord?=null
        try{
            val size=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);check(size>0){"Microphone buffer unavailable"}
            val reader=AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,maxOf(size,6400));rec=reader;check(reader.state==AudioRecord.STATE_INITIALIZED){"Microphone unavailable"};reader.startRecording();check(reader.recordingState==AudioRecord.RECORDSTATE_RECORDING){"Microphone did not start"}
            var n=0;val deadline=android.os.SystemClock.elapsedRealtime()+7500L
            while(n<pcm.size){check(ticket==epoch&&allowed(c,a,owner)&&android.os.SystemClock.elapsedRealtime()<deadline){"Recording stopped"};val got=reader.read(pcm,n,min(320,pcm.size-n));check(got>0){"Microphone read failed"};n+=got}
            reader.stop();reader.release();rec=null
            val e=Core.make(label,pcm)
            return synchronized(gate){check(ticket==epoch&&allowed(c,a,owner)){"Recording cancelled"};val old=load(c,owner);if(!inspect){val next=Core.add(old,e);save(c,owner,next);status(next)}else{
                val (best,early)=Core.inspect(old,e);mapOf("candidate" to (best?.let{Core.labels[it.label]}?:"Unknown"),"distance" to (best?.distance?:-1.0),"margin" to (best?.margin?:-1.0),"proposal" to (best?.proposal?:false),"wakeProposal" to (early!=null),"prefixMs" to (early?.let{(it.step-1)*30+45}?:0),"coverage" to (early?.coverage?:0.0))
            }}
        }finally{try{rec?.stop()}catch(_:Exception){};try{rec?.release()}catch(_:Exception){};pcm.fill(0);synchronized(gate){busy=false}}
    }
}
