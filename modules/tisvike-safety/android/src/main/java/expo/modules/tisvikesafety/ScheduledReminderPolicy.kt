package expo.modules.tisvikesafety

internal object ScheduledReminderPolicy {
  const val LEAD=30L*60*1000
  const val GRACE=15L*60*1000
  const val HORIZON=98L*86400000
  fun validId(id:String)=id.matches(Regex("[a-f0-9]{32}"))
  fun next(at:Long,now:Long,delivered:Int):Long? {
    if(at<now-GRACE||at>now+HORIZON)return null
    if(delivered<1 && now<at)return maxOf(now+1000,at-LEAD)
    if(delivered<2)return maxOf(now+1000,at)
    return null
  }
  fun phase(at:Long,now:Long,delivered:Int):Int {
    if(at<now-GRACE||at>now+HORIZON)return 0
    if(now>=at&&delivered<2)return 2
    if(now>=at-LEAD&&delivered<1)return 1
    return 0
  }
}
