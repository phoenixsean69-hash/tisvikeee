package expo.modules.tisvikesafety

/** Pure policy: monotonic deadline, maximum attempts, freshness and SOS priority. */
object SmsJourneyPolicy {
 const val WINDOW=1800000L
 const val INTERVAL=300000L
 const val MAX_ATTEMPTS=6
 fun eligible(now:Long,started:Long,lastAttempt:Long,attempts:Int,ageMs:Long,accuracy:Float,checking:Boolean):Boolean =
   !checking && now>=started && now-started<WINDOW && attempts in 0 until MAX_ATTEMPTS &&
   (attempts==0 || now>=lastAttempt && now-lastAttempt>=INTERVAL) &&
   ageMs in 0..30000 && accuracy.isFinite() && accuracy in 0f..100f
 fun message(lat:Double,lon:Double,time:String,accuracy:Float):String {
   require(lat.isFinite()&&lon.isFinite()&&lat in -90.0..90.0&&lon in -180.0..180.0&&accuracy.isFinite()&&accuracy in 0f..100f)
   return String.format(java.util.Locale.US,"Tisvike journey: %.5f, %.5f (+/-%dm), %s UTC. Not SOS. https://maps.google.com/?q=%.5f,%.5f",lat,lon,accuracy.toInt(),time,lat,lon)
 }
}
