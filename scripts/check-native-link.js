// Preflight: detect whether EAS / Expo Android autolinking will include our direct SMS bridge.
// This is a local build check; passing it is not proof that Android grants SMS permissions.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const configFile = path.join(root, 'modules', 'tisvike-safety', 'expo-module.config.json');
const cfg = JSON.parse(fs.readFileSync(configFile, 'utf8'));
if (!cfg.platforms?.includes('android') || !cfg.android?.modules?.includes('expo.modules.tisvikesafety.TisvikeSafetyModule')) {
  console.error('FAIL: Local native module config missing Android class registration.'); process.exit(1);
}
const isWin = process.platform === 'win32';
const result = spawnSync(isWin ? 'npx.cmd' : 'npx', ['--no-install','expo-modules-autolinking','resolve','--platform','android'], {
  cwd: root, encoding: 'utf8', timeout: 90000, shell: isWin, windowsHide: true
});
if (result.error || result.status !== 0) {
  console.error('FAIL: Expo autolinking could not run. Install node dependencies and try again.');
  console.error(result.error?.message || result.stderr || result.stdout);
  process.exit(1);
}
const output = result.stdout || '';
if (!output.includes('tisvike-safety') || !output.includes('TisvikeSafetyModule')) {
  console.error('FAIL: TisvikeSafety native module NOT found by Android Expo autolinking.');
  console.error('Check modules/tisvike-safety/expo-module.config.json and package.json, and rebuild the APK.');
  process.exit(1);
}
console.log('PASS: Android Expo autolinking resolves the TisvikeSafety native module.');
