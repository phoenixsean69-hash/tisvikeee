/* Structural preflight. Run `npm run test:source`; device verification still required. */
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const files = [
  'index.js', 'App.js', 'app.json', 'package.json', 'babel.config.js',
  'src/theme.js', 'src/components/UI.js', 'src/data/store.js', 'src/services/device.js',
  'src/screens/Home.js', 'src/screens/Ride.js', 'src/screens/SOS.js',
  'src/screens/Profile.js', 'src/screens/Feature.js', 'src/screens/PlacePicker.js',
  'src/services/autoSafety.js', 'src/services/directAndroid.js', 'src/services/motionDetector.js',
  'modules/tisvike-safety/android/build.gradle',
  'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/TisvikeSafetyModule.kt',
  'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/SafetyMonitorService.kt',
  'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/SafetyActions.kt',
  'modules/tisvike-safety/android/src/main/AndroidManifest.xml',
  'modules/tisvike-safety/android/src/main/res/raw/safety_confirm.mp3',
  'modules/tisvike-safety/expo-module.config.json', 'modules/tisvike-safety/android/consumer-rules.pro', 'scripts/check-native-link.js', 'scripts/test-emergency.js', 'scripts/test-encoding.js', 'eas.json',
  'assets/icon.png', 'assets/adaptive-icon.png', 'assets/safety-confirm.mp3', 'Start-Tisvike.ps1', 'Start-Tisvike.bat',
];
for (const file of files) assert(fs.existsSync(path.join(root, file)), `Missing: ${file}`);
const pkg = require(path.join(root, 'package.json'));
const cfg = require(path.join(root, 'app.json'));
assert(/^~?\^?58\./.test(pkg.dependencies.expo), 'Requires Expo SDK 58');
assert.equal(cfg.expo.extra.mode, 'lock-screen-safety-beta');
for (const dep of ['babel-preset-expo', 'expo-location', 'expo-sms', 'expo-sensors', 'expo-modules-core', 'expo-dev-client', 'expo-audio', 'react-native-webview', '@react-native-async-storage/async-storage']) {
  assert(pkg.dependencies[dep] || pkg.devDependencies[dep], `Missing dependency: ${dep}`);
}
const srcFiles = files.filter(f => f.endsWith('.js'));
assert(cfg.expo.android.permissions.includes('SEND_SMS'));
assert(cfg.expo.android.permissions.includes('CALL_PHONE'));
for (const file of srcFiles) {
  const contents = fs.readFileSync(path.join(root, file), 'utf8');
  for (const match of contents.matchAll(/\bfrom\s+['"](\.{1,2}\/[^'"\n]+)['"]/g)) {
    const target = path.resolve(path.dirname(path.join(root, file)), match[1]);
    assert(fs.existsSync(`${target}.js`) || fs.existsSync(`${target}.mjs`) || fs.existsSync(path.join(target, 'index.js')),
      `Unresolved relative import ${match[1]} from ${file}`);
  }
}
assert(!fs.readFileSync(path.join(root, 'src/screens/Ride.js'), 'utf8').includes('5 min (sample)'));
assert(!fs.readFileSync(path.join(root, 'src/screens/SOS.js'), 'utf8').includes('SOS preview complete'));
assert(fs.readFileSync(path.join(root, 'App.js'), 'utf8').includes('model.safety.testMotion'), 'Missing sensor test mode: motion must work even without SMS bridge');
assert(fs.readFileSync(path.join(root, 'src/screens/SOS.js'), 'utf8').includes('NOT LINKED in installed APK'), 'Outdated Expo Go error message');
for (const permission of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'FOREGROUND_SERVICE_LOCATION','WAKE_LOCK'])
  assert(cfg.expo.android.permissions.includes(permission), `Missing ${permission}`);
console.log(`PASS: ${files.length} required source/assets, SDK 58 configuration, Android permissions, native module and local imports`);
