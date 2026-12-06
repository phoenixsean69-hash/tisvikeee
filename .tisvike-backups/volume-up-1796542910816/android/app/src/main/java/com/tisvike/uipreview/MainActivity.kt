package com.tisvike.uipreview

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  // TISVIKE_VOLUME_SHAKE_BEGIN
  private val tisvikeKeyHandler = android.os.Handler(android.os.Looper.getMainLooper())
  private var tisvikeVolumeHeld = false
  private val tisvikeArmTask = Runnable {
    if (tisvikeVolumeHeld && hasWindowFocus() && !isFinishing &&
        expo.modules.tisvikesafety.VolumeShakeGate.arm()) {
      android.widget.Toast.makeText(this, "Shake armed for 20 seconds", android.widget.Toast.LENGTH_SHORT).show()
      try {
        val v = getSystemService(android.content.Context.VIBRATOR_SERVICE) as android.os.Vibrator
        if (android.os.Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createOneShot(100L, android.os.VibrationEffect.DEFAULT_AMPLITUDE))
        else v.vibrate(100L)
      } catch (_: Exception) { }
    }
  }
  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (!hasFocus) { tisvikeVolumeHeld = false; tisvikeKeyHandler.removeCallbacks(tisvikeArmTask) }
  }
  override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
    if (event.keyCode == android.view.KeyEvent.KEYCODE_VOLUME_DOWN) {
      if (event.action == android.view.KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
        tisvikeKeyHandler.removeCallbacks(tisvikeArmTask)
        tisvikeVolumeHeld = expo.modules.tisvikesafety.VolumeShakeGate.canArm()
        if (tisvikeVolumeHeld) tisvikeKeyHandler.postDelayed(tisvikeArmTask, 2000L)
      } else if (event.action == android.view.KeyEvent.ACTION_UP) {
        tisvikeVolumeHeld = false
        tisvikeKeyHandler.removeCallbacks(tisvikeArmTask)
      }
    }
    // Preserve Android volume behavior; this is not a global hardware shortcut.
    return super.dispatchKeyEvent(event)
  }
  // TISVIKE_VOLUME_SHAKE_END

  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme);
    super.onCreate(null)
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }
}
