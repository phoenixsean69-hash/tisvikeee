/* Structural preflight. Run `npm run test:source`; device verification still required. */
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const files = [
  'index.js', 'App.js', 'app.json', 'package.json', 'babel.config.js',
  'src/theme.js', 'src/components/UI.js', 'src/data/store.js', 'src/services/device.js',
  'src/screens/Home.js', 'src/screens/Ride.js', 'src/screens/SOS.js',
  'src/screens/Profile.js', 'src/screens/Feature.js',
  'src/services/autoSafety.js', 'src/services/directAndroid.js', 'src/services/motionDetector.js',
  'modules/tisvike-safety/android/build.gradle',
  'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/TisvikeSafetyModule.kt',
  'modules/tisvike-safety/expo-module.config.json', 'eas.json',
  'assets/icon.png', 'assets/adaptive-icon.png', 'Start-Tisvike.ps1', 'Start-Tisvike.bat',
];
for (const file of files) assert(fs.existsSync(path.join(root, file)), `Missing: ${file}`);
const pkg = require(path.join(root, 'package.json'));
const cfg = require(path.join(root, 'app.json'));
assert(/^~?\^?58\./.test(pkg.dependencies.expo), 'Requires Expo SDK 58');
assert.equal(cfg.expo.extra.mode, 'foreground-safety-prototype');
for (const dep of ['babel-preset-expo', 'expo-location', 'expo-sms', 'expo-sensors', 'expo-modules-core', 'expo-dev-client', '@react-native-async-storage/async-storage']) {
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
console.log(`PASS: ${files.length} required source/assets, SDK 58 configuration, Android permissions, native module and local imports`);
