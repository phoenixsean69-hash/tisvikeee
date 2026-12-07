package expo.modules.tisvikesafety

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/** Opt-in, account-bound, provisional inbox. Never treats an SMS as an authenticated booking. */
object ScheduledSmsInbox {
  private const val PREFS="tisvike_scheduled_sms_v1"
  private const val CHANNEL="tisvike_scheduled_sms_v1"
  private const val NOTICE=73419
  private const val DAY=86400000L
  private fun prefs(c:Context)=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE)
  private fun manager(c:Context)=c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private fun permission(c:Context)=c.checkSelfPermission(Manifest.permission.RECEIVE_SMS)==PackageManager.PERMISSION_GRANTED
  private fun ownerOk(s:String)=s.matches(Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,35}"))
  @Synchronized fun configure(c:Context,owner:String,role:String,enabled:Boolean):Boolean {
    if(!ownerOk(owner)||role !in setOf("user","driver"))return false
    val p=prefs(c);val same=p.getString("owner","")==owner&&p.getString("role","")==role
    if(!enabled){if(!same)return true;manager(c).cancel(NOTICE);return p.edit().remove("until").commit()}
    if(!permission(c))return false
    val e=p.edit();if(!same){e.clear();manager(c).cancel(NOTICE)}
    return e.putString("owner",owner).putString("role",role).putLong("until",System.currentTimeMillis()+DAY).commit()
  }
  @Synchronized fun clearOther(c:Context,owner:String,role:String):Boolean {
    val p=prefs(c);if(p.getString("owner","")==owner&&p.getString("role","")==role)return true
    manager(c).cancel(NOTICE);return p.edit().clear().commit()
  }
  private fun enabled(c:Context)=permission(c)&&prefs(c).getLong("until",0)>System.currentTimeMillis()
  private fun load(c:Context):JSONArray {
    val out=JSONArray();val rows=try{JSONArray(prefs(c).getString("items","[]"))}catch(_:Exception){JSONArray()}
    val now=System.currentTimeMillis()
    for(i in 0 until rows.length()){
      val r=rows.optJSONObject(i)?:continue;val age=now-r.optLong("receivedAt",0);val at=r.optLong("pickupAt",0)
      if(age>=0&&age<=97*DAY&&(if(at>0)now<=at+7*DAY else age<=7*DAY))out.put(r)
    };return out
  }
  @Synchronized fun snapshot(c:Context,owner:String,role:String):String {
    val p=prefs(c);if(!ownerOk(owner)||p.getString("owner","")!=owner||p.getString("role","")!=role)return JSONObject().put("enabled",false).put("items",JSONArray()).toString()
    val rows=load(c);p.edit().putString("items",rows.toString()).apply()
    return JSONObject().put("enabled",enabled(c)).put("items",rows).toString()
  }
  @Synchronized fun ingest(c:Context,sender:String,body:String):Boolean {
    if(!enabled(c))return false
    val p=prefs(c);val owner=p.getString("owner","")?:"";val role=p.getString("role","")?:""
    if(!ownerOk(owner))return false
    val message=ScheduledSmsProtocol.parse(body)?:return false;val phone=ScheduledSmsProtocol.phone(sender)?:return false;val now=System.currentTimeMillis()
    if(!ScheduledSmsProtocol.allowed(message,role,now))return false
    val rows=load(c)
    for(i in 0 until rows.length()){
      val r=rows.optJSONObject(i)?:continue
      // Reject duplicates, including altered request content under the same reference and sender.
      if(r.optString("requestId")==message.id&&r.optString("sender")==phone&&r.optString("type")==message.type&&r.optString("decision")== (message.decision?:""))return false
    }
    if(rows.length()>=200)return false
    rows.put(JSONObject().put("requestId",message.id).put("type",message.type).put("decision",message.decision?:"").put("sender",phone).put("body",body).put("receivedAt",now).put("pickupAt",message.pickupAt?:0))
    val saved=p.edit().putString("items",rows.toString()).commit();if(saved)notify(c);return saved
  }
  @Suppress("DEPRECATION") private fun notify(c:Context){try{
    if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return
    val nm=manager(c)
    if(Build.VERSION.SDK_INT>=26){val channel=NotificationChannel(CHANNEL,"Planned rides",NotificationManager.IMPORTANCE_HIGH);channel.lockscreenVisibility=Notification.VISIBILITY_PRIVATE;nm.createNotificationChannel(channel)}
    val launch=c.packageManager.getLaunchIntentForPackage(c.packageName)?:return;launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val pi=PendingIntent.getActivity(c,NOTICE,launch,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(c,CHANNEL) else Notification.Builder(c)
    nm.notify(NOTICE,b.setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle("Tisvike planned ride").setContentText("Open Tisvike to review a scheduled ride message.").setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(pi).setAutoCancel(true).build())
  }catch(_:Exception){}}
}
