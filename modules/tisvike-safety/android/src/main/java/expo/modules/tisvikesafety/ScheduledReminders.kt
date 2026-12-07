package expo.modules.tisvikesafety

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/** Only stores account ID, ride references, pickup timestamps and delivery phases. */
object ScheduledReminders {
  private const val PREFS="tisvike_scheduled_reminders_v1"
  private const val CHANNEL="tisvike_planned_reminders_v1"
  private const val NOTICE=73420
  private fun prefs(c:Context)=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE)
  private fun alarm(c:Context)=c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  private fun manager(c:Context)=c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private fun ownerOk(s:String)=s.matches(Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,35}"))
  private fun pending(c:Context)=PendingIntent.getBroadcast(c,NOTICE,Intent(c,ScheduledReminderReceiver::class.java).setAction("tisvike.PLANNED_REMINDER"),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  private fun rows(c:Context)=try{JSONArray(prefs(c).getString("rows","[]"))}catch(_:Exception){JSONArray()}
  private fun exact(c:Context)=Build.VERSION.SDK_INT<31||alarm(c).canScheduleExactAlarms()
  private fun permitted(c:Context)=manager(c).areNotificationsEnabled()&&(Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)
  @Synchronized fun bind(c:Context,owner:String):Boolean {
    val target=if(ownerOk(owner))owner else "";val p=prefs(c)
    if(p.getString("owner","")==target)return true
    alarm(c).cancel(pending(c));manager(c).cancel(NOTICE)
    return p.edit().clear().putString("owner",target).commit()
  }
  @Synchronized fun replace(c:Context,owner:String,json:String):String {
    val p=prefs(c);require(ownerOk(owner)&&p.getString("owner","")==owner) {"Reminder account changed"}
    require(json.length<=32000);val input=JSONArray(json);require(input.length()<=200)
    val now=System.currentTimeMillis();val old=rows(c);val previous=mutableMapOf<String,JSONObject>();val seen=mutableSetOf<String>();val out=JSONArray()
    for(i in 0 until old.length()){val r=old.getJSONObject(i);previous[r.getString("id")]=r}
    for(i in 0 until input.length()){
      val r=input.getJSONObject(i);val id=r.getString("id");val at=r.getLong("at")
      require(ScheduledReminderPolicy.validId(id)&&seen.add(id)&&at<=now+ScheduledReminderPolicy.HORIZON)
      if(at<now-ScheduledReminderPolicy.GRACE)continue
      val prior=previous[id];val delivered=if(prior!=null&&prior.optLong("at")==at)prior.optInt("delivered",0) else 0
      out.put(JSONObject().put("id",id).put("at",at).put("delivered",delivered))
    }
    check(p.edit().putString("rows",out.toString()).commit()) {"Reminder storage unavailable"}
    if(out.toString()!=old.toString())manager(c).cancel(NOTICE);schedule(c)
    return JSONObject().put("count",out.length()).put("exact",exact(c)).put("notifications",permitted(c)).toString()
  }
  @Synchronized fun schedule(c:Context){
    val operation=pending(c);val a=alarm(c);a.cancel(operation)
    if(!ownerOk(prefs(c).getString("owner","")?:""))return
    val now=System.currentTimeMillis();val items=rows(c);var next:Long?=null
    for(i in 0 until items.length()){val r=items.getJSONObject(i);val t=ScheduledReminderPolicy.next(r.getLong("at"),now,r.optInt("delivered",0))?:continue;next=minOf(next?:t,t)}
    val at=next?:return
    try{if(exact(c))a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,operation) else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,operation)}catch(_:SecurityException){a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,operation)}
  }
  @Synchronized fun fire(c:Context){
    val p=prefs(c);if(!ownerOk(p.getString("owner","")?:""))return
    val now=System.currentTimeMillis();val items=rows(c);var count=0;var due=0
    for(i in 0 until items.length()){
      val r=items.getJSONObject(i);val phase=ScheduledReminderPolicy.phase(r.getLong("at"),now,r.optInt("delivered",0));if(phase==0)continue
      count++;if(phase==2)due++;r.put("delivered",phase)
    }
    if(count>0&&p.edit().putString("rows",items.toString()).commit()&&permitted(c))notify(c,count,due)
    schedule(c)
  }
  @Suppress("DEPRECATION") private fun notify(c:Context,count:Int,due:Int){
    val nm=manager(c)
    if(Build.VERSION.SDK_INT>=26){val channel=NotificationChannel(CHANNEL,"Planned ride reminders",NotificationManager.IMPORTANCE_HIGH);channel.lockscreenVisibility=Notification.VISIBILITY_PRIVATE;nm.createNotificationChannel(channel)}
    val launch=c.packageManager.getLaunchIntentForPackage(c.packageName)?:return
    val pi=PendingIntent.getActivity(c,NOTICE,launch,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(c,CHANNEL) else Notification.Builder(c)
    nm.notify(NOTICE,b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(if(due>0)"Planned pickup due" else "Planned pickup approaching").setContentText(if(count>1)"Review your upcoming rides in Tisvike." else "Open Tisvike to confirm the latest booking status.").setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(pi).setAutoCancel(true).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL).build())
  }
}
class ScheduledReminderReceiver:BroadcastReceiver(){override fun onReceive(context:Context,intent:Intent){try{when(intent.action){"tisvike.PLANNED_REMINDER"->ScheduledReminders.fire(context);Intent.ACTION_BOOT_COMPLETED,Intent.ACTION_TIME_CHANGED,"android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED"->ScheduledReminders.schedule(context)}}catch(_:Exception){}}}
