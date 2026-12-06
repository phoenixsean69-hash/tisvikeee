const { withMainActivity } = require('expo/config-plugins');
const code = "\n  // TISVIKE_VOLUME_SHAKE_BEGIN\n  private val tisvikeKeyHandler = android.os.Handler(android.os.Looper.getMainLooper())\n  private var tisvikeVolumeHeld = false\n  private val tisvikeArmTask = Runnable {\n    if (tisvikeVolumeHeld && hasWindowFocus() && !isFinishing &&\n        expo.modules.tisvikesafety.VolumeCallGate.trigger(this)) {\n      android.widget.Toast.makeText(this, \"Tisvike volume call: \" + expo.modules.tisvikesafety.VolumeCallGate.status(), android.widget.Toast.LENGTH_SHORT).show()\n    } else if (tisvikeVolumeHeld && hasWindowFocus() && !isFinishing &&\n        expo.modules.tisvikesafety.VolumeShakeGate.arm()) {\n      android.widget.Toast.makeText(this, \"Shake armed for 20 seconds\", android.widget.Toast.LENGTH_SHORT).show()\n      try {\n        val v = getSystemService(android.content.Context.VIBRATOR_SERVICE) as android.os.Vibrator\n        if (android.os.Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createOneShot(100L, android.os.VibrationEffect.DEFAULT_AMPLITUDE))\n        else v.vibrate(100L)\n      } catch (_: Exception) { }\n    }\n  }\n  override fun onWindowFocusChanged(hasFocus: Boolean) {\n    super.onWindowFocusChanged(hasFocus)\n    if (!hasFocus) { tisvikeVolumeHeld = false; tisvikeKeyHandler.removeCallbacks(tisvikeArmTask); expo.modules.tisvikesafety.VolumeCallGate.disarm() }\n  }\n  override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {\n    if (event.keyCode == android.view.KeyEvent.KEYCODE_VOLUME_DOWN) {\n      if (event.action == android.view.KeyEvent.ACTION_DOWN && event.repeatCount == 0) {\n        tisvikeKeyHandler.removeCallbacks(tisvikeArmTask)\n        tisvikeVolumeHeld = expo.modules.tisvikesafety.VolumeCallGate.canArm() || expo.modules.tisvikesafety.VolumeShakeGate.canArm()\n        if (tisvikeVolumeHeld) tisvikeKeyHandler.postDelayed(tisvikeArmTask, 2000L)\n      } else if (event.action == android.view.KeyEvent.ACTION_UP) {\n        tisvikeVolumeHeld = false\n        tisvikeKeyHandler.removeCallbacks(tisvikeArmTask)\n      }\n    }\n    // Preserve Android volume behavior; this is not a global hardware shortcut.\n    return super.dispatchKeyEvent(event)\n  }\n  // TISVIKE_VOLUME_SHAKE_END\n";
function inject(contents){
 if(contents.includes('TISVIKE_VOLUME_SHAKE_BEGIN')){
   if(contents.includes('VolumeCallGate.trigger(this)'))return contents;
   const begin=contents.indexOf('  // TISVIKE_VOLUME_SHAKE_BEGIN'),endMarker='  // TISVIKE_VOLUME_SHAKE_END',end=contents.indexOf(endMarker,begin);
   if(begin<0||end<0)throw Error('Incomplete existing Tisvike native key handler');
   return contents.slice(0,begin)+code+contents.slice(end+endMarker.length);
 }
 if(/\bfun\s+(dispatchKeyEvent|onWindowFocusChanged)\s*\(/.test(contents))throw Error('Existing MainActivity key handler must be merged manually.');
 const m=/class\s+MainActivity\s*:\s*ReactActivity\s*\(\s*\)\s*\{/.exec(contents);
 if(!m)throw Error('Expected Kotlin Expo MainActivity extending ReactActivity.');
 const i=m.index+m[0].length;
 return contents.slice(0,i)+code+contents.slice(i);
}
module.exports = config => withMainActivity(config, cfg => {
 if(cfg.modResults.language!=='kt')throw Error('Tisvike volume gesture requires Kotlin MainActivity.');
 cfg.modResults.contents=inject(cfg.modResults.contents);return cfg;
});
module.exports.inject=inject;
