package expo.modules.tisvikesafety

import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** TISVIKE_LOCK_CHECK_V1: no keyguard dismissal, account details, or access to app screens. */
class SafetyCheckActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private var token: String? = null
  private lateinit var counter: TextView
  private lateinit var confirm: Button
  private val tick = object : Runnable {
    override fun run() {
      val now = SystemClock.elapsedRealtime()
      val check = LockCheckSession.current(token, now)
      if (check == null) { finish(); return }
      counter.text = ((check.deadline - now + 999L) / 1000L).toString()
      handler.postDelayed(this, 150L)
    }
  }
  override fun onCreate(savedInstanceState: Bundle?) {
    // TISVIKE_AWAKE_SAFETY_MODAL_V1: reuse the same native confirmation view as a floating dialog when awake.
    val keyguard = getSystemService(android.content.Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
    val power = getSystemService(android.content.Context.POWER_SERVICE) as android.os.PowerManager
    val awakeModal = intent.getBooleanExtra("awakeSafetyModal", false) && !keyguard.isKeyguardLocked && power.isInteractive
    if (awakeModal) setTheme(android.R.style.Theme_Material_Light_Dialog_NoActionBar)
    super.onCreate(savedInstanceState)
    token = intent.getStringExtra("lockCheckToken")
    val check = LockCheckSession.current(token, SystemClock.elapsedRealtime())
    if (check == null) { finish(); return }
    if (awakeModal) {
      setFinishOnTouchOutside(false)
      window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
      window.setDimAmount(0.55f)
    } else if (Build.VERSION.SDK_INT >= 27) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    window.statusBarColor = Color.rgb(8,43,88)
    window.navigationBarColor = Color.rgb(8,43,88)
    val scroll = ScrollView(this).apply { isFillViewport = true; setBackgroundColor(Color.rgb(245,247,250)) }
    val content = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
      setPadding(dp(24), dp(28), dp(24), dp(28))
    }
    scroll.addView(content, android.widget.FrameLayout.LayoutParams(-1,-2))
    fun label(value: String, size: Float, color: Int, bold: Boolean = false): TextView = TextView(this).apply {
      text = value; textSize = size; setTextColor(color); gravity = Gravity.CENTER
      if (bold) setTypeface(Typeface.DEFAULT, Typeface.BOLD)
    }
    fun append(view: android.view.View, top: Int) {
      content.addView(view, LinearLayout.LayoutParams(-1,-2).apply { topMargin = dp(top) })
    }
    val navy = Color.rgb(8,43,88)
    val muted = Color.rgb(71,85,105)
    append(label("TISVIKE", 23f, navy, true), 0)
    append(label(if (check.testOnly) "TEST ONLY - NO SMS OR CALLS" else "SAFETY CHECK", 15f, muted, true), 28)
    append(label("Are you OK?", 32f, navy, true), 12)
    counter = label("", 68f, Color.rgb(185,28,28), true)
    append(counter, 12)
    append(label("Seconds remaining", 16f, muted), 0)
    append(label(if (check.testOnly) "This test will not contact anyone." else "Enabled emergency alerts may be attempted if you do not respond.", 18f, muted), 20)
    confirm = Button(this).apply {
      text = "I AM OK - CANCEL"; textSize = 22f; setAllCaps(false); setTextColor(Color.WHITE)
      setTypeface(Typeface.DEFAULT, Typeface.BOLD); minHeight = dp(88)
      background = GradientDrawable().apply { setColor(navy); cornerRadius = dp(12).toFloat() }
      setOnClickListener {
        isEnabled = false
        LockCheckSession.cancel(token, SystemClock.elapsedRealtime())
        finish()
      }
    }
    append(confirm, 28)
    append(label("Your phone stays locked if it was locked.", 14f, muted), 16)
    setContentView(scroll)
    if (awakeModal) {
      val width = minOf((resources.displayMetrics.widthPixels * 0.92f).toInt(), dp(560))
      window.setLayout(width, WindowManager.LayoutParams.WRAP_CONTENT)
    }
    tick.run()
  }
  private fun dp(value: Int): Int = (value * resources.displayMetrics.density + 0.5f).toInt()
  override fun onDestroy() { handler.removeCallbacks(tick); super.onDestroy() }
}
