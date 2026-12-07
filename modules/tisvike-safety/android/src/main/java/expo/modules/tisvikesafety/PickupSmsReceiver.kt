package expo.modules.tisvikesafety

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Telephony
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Separate driver-only opt-in inbox. Never reads the SMS database or sends an SMS. */
object PickupInbox {
  private const val PREFS="tisvike_pickup_sms_v1"
  private const val CHANNEL="tisvike_pickup_requests_v1"
  private const val NOTIFICATION=73418
  private const val TTL=24L*60*60*1000
  private fun prefs(c:Context)=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE)
  private fun manager(c:Context)=c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private fun authorized(c:Context)=c.checkSelfPermission(Manifest.permission.RECEIVE_SMS)==PackageManager.PERMISSION_GRANTED
  private fun ownerValid(s:String)=s.matches(Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,35}"))
  fun newId()=UUID.randomUUID().toString().replace("-","")
  @Synchronized fun configure(c:Context,owner:String,enabled:Boolean):Boolean {
    val p=prefs(c);val old=p.getString("owner","")?:""
    if(!ownerValid(owner))return false
    if(!enabled){if(old==owner){p.edit().remove("until").apply();manager(c).cancel(NOTIFICATION)};return true}
    if(!authorized(c))return false
    val editor=p.edit();if(old!=owner){editor.clear()};return editor.putString("owner",owner).putLong("until",System.currentTimeMillis()+TTL).commit()
  }
  @Synchronized fun clearOther(c:Context,owner:String):Boolean {
    val p=prefs(c);val old=p.getString("owner","")?:""
    if(old.isNotEmpty()&&old!=owner){val ok=p.edit().clear().commit();manager(c).cancel(NOTIFICATION);return ok};return true
  }
  private fun enabled(c:Context):Boolean=authorized(c)&&prefs(c).getLong("until",0)>System.currentTimeMillis()
  private fun load(c:Context):JSONArray {
    val result=JSONArray();val old=try{JSONArray(prefs(c).getString("items","[]"))}catch(_:Exception){JSONArray()}
    val now=System.currentTimeMillis();for(i in 0 until old.length()){val item=old.optJSONObject(i)?:continue;val age=now-item.optLong("receivedAt",0);if(age in 0..(7*TTL)){if(age>6L*60*60*1000&&item.optString("state")=="new")item.put("state","expired");result.put(item)}};return result
  }
  @Synchronized fun snapshot(c:Context,owner:String):String {
    if(!ownerValid(owner)||prefs(c).getString("owner","")!=owner)return JSONObject().put("enabled",false).put("items",JSONArray()).toString()
    val rows=load(c);prefs(c).edit().putString("items",rows.toString()).apply()
    return JSONObject().put("enabled",enabled(c)).put("items",rows).toString()
  }
  @Synchronized fun mark(c:Context,owner:String,id:String,state:String):Boolean {
    if(!ownerValid(owner)||prefs(c).getString("owner","")!=owner||state !in setOf("accepted","declined","completed","cancelled"))return false
    val rows=load(c);for(i in 0 until rows.length()){
      val item=rows.getJSONObject(i);if(item.optString("id")!=id)continue
      val from=item.optString("state");if(from==state)return true
      if((from=="new"&&state in setOf("accepted","declined"))||(from=="accepted"&&state in setOf("completed","cancelled"))){item.put("state",state);val ok=prefs(c).edit().putString("items",rows.toString()).commit();if(ok&&!hasNew(rows))manager(c).cancel(NOTIFICATION);return ok};return false
    };return false
  }
  private fun hasNew(rows:JSONArray):Boolean=(0 until rows.length()).any{rows.optJSONObject(it)?.optString("state")=="new"}
  @Synchronized fun ingest(c:Context,owner:String?,sender:String,body:String,manual:Boolean=false):Boolean {
    val p=prefs(c);val current=p.getString("owner","")?:""
    if(!ownerValid(current)||(owner!=null&&owner!=current)||(!manual&&!enabled(c)))return false
    val parsed=PickupSmsProtocol.parse(body)?:return false;val phone=PickupSmsProtocol.phone(sender)?:return false
    val rows=load(c);for(i in 0 until rows.length())if(rows.optJSONObject(i)?.optString("id")==parsed.id)return false
    // Bound storage; no eviction of pending requests to make space for spam.
    if(rows.length()>=200)return false
    rows.put(JSONObject().put("id",parsed.id).put("sender",phone).put("pickup",parsed.pickup).put("destination",parsed.destination).put("drop",parsed.drop).put("receivedAt",System.currentTimeMillis()).put("state","new"))
    val ok=p.edit().putString("items",rows.toString()).commit();if(ok&&!manual)notify(c);return ok
  }
  @Synchronized fun manual(c:Context,owner:String,sender:String,body:String):Boolean {
    if(!ownerValid(owner))return false
    val p=prefs(c);if(p.getString("owner","")!=owner){if(!p.edit().clear().putString("owner",owner).commit())return false}
    return ingest(c,owner,sender,body,true)
  }
  @Suppress("DEPRECATION")
  private fun notify(c:Context){
    try {
      if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return
      val nm=manager(c);if(Build.VERSION.SDK_INT>=26){val channel=NotificationChannel(CHANNEL,"Pickup requests",NotificationManager.IMPORTANCE_HIGH);channel.description="Incoming Tisvike pickup SMS requests";channel.lockscreenVisibility=Notification.VISIBILITY_PRIVATE;nm.createNotificationChannel(channel)}
      val launch=c.packageManager.getLaunchIntentForPackage(c.packageName)?:return
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      val pi=PendingIntent.getActivity(c,NOTIFICATION,launch,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(c,CHANNEL) else Notification.Builder(c)
      b.setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle("Tisvike pickup request").setContentText("Open to review and accept or decline.").setContentIntent(pi).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).setCategory(Notification.CATEGORY_MESSAGE).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL)
      nm.notify(NOTIFICATION,b.build())
    }catch(_:Exception){} // Inbox persists even when notifications are blocked.
  }
}
class PickupSmsReceiver:BroadcastReceiver(){
  override fun onReceive(context:Context,intent:Intent){
    if(intent.action!=Telephony.Sms.Intents.SMS_RECEIVED_ACTION)return
    try{
      val parts=Telephony.Sms.Intents.getMessagesFromIntent(intent);if(parts.isEmpty()||parts.size>10)return
      val sender=parts[0].originatingAddress?:return
      if(parts.any{it.originatingAddress!=sender})return
      val age=System.currentTimeMillis()-parts[0].timestampMillis
      if(age < -10L*60*1000 || age > 6L*60*60*1000)return
      val body=parts.joinToString(""){it.messageBody?:""}
      PickupInbox.ingest(context,null,sender,body)
      ScheduledSmsInbox.ingest(context,sender,body)
    }catch(_:Exception){} // Never log SMS or interfere with the default SMS app.
  }
}
