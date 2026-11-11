// Tisvike: guard against a Git/EAS upload that silently omits Kotlin code.
// A passing Expo Autolinking check on the PC is NOT sufficient if the source
// folder is ignored by Git or .easignore and excluded from the cloud archive.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const rel = 'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/TisvikeSafetyModule.kt';
const kotlin = path.join(root, rel);
const failures = [];
if (!fs.existsSync(kotlin)) failures.push(`Missing Kotlin module file: ${rel}`);
const gitignore = path.join(root, '.gitignore');
if (fs.existsSync(gitignore)) {
  const text = fs.readFileSync(gitignore, 'utf8');
  if (/^\s*android\/[ \t]*$/m.test(text)) {
    failures.push('Root .gitignore has an unanchored android/ pattern. Change it to /android/ so nested module code is included.');
  }
}
const easignore = path.join(root, '.easignore');
if (fs.existsSync(easignore)) {
  const text = fs.readFileSync(easignore, 'utf8');
  if (/^\s*android\/[ \t]*$/m.test(text) || /^\s*\*\*\/android\/?[ \t]*$/m.test(text)) {
    failures.push('.easignore still excludes nested Android folders; anchor the rule to /android/.');
  }
}
function git(args) {
  return spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true });
}
const inside = git(['rev-parse', '--is-inside-work-tree']);
if (inside.status !== 0) failures.push('Not a Git repository. Run git init before building.');
else if (fs.existsSync(kotlin)) {
  const excluded = git(['check-ignore', '-v', '--no-index', '--', rel]);
  if (excluded.status === 0) failures.push(`Git excludes native code: ${excluded.stdout.trim()}`);
  else if (excluded.status !== 1) failures.push(`git check-ignore failed: ${excluded.stderr}`);
  const tracked = git(['ls-files', '--error-unmatch', '--', rel]);
  if (tracked.status !== 0) failures.push(`Native Kotlin source is not staged/tracked by Git. Run: git add -- "${rel}"`);
}
const moduleConfig = path.join(root, 'modules/tisvike-safety/expo-module.config.json');
if (!fs.existsSync(moduleConfig)) failures.push('Missing expo-module.config.json');
else {
  const cfg=JSON.parse(fs.readFileSync(moduleConfig,'utf8'));
  if (!cfg.android?.modules?.includes('expo.modules.tisvikesafety.TisvikeSafetyModule')) failures.push('Wrong module registration name in expo-module.config.json');
}
if (failures.length) {
  failures.forEach(f=>console.error('FAIL:',f));
  process.exit(1);
}
console.log('PASS: Kotlin native source exists, is not Git-ignored, and is staged/tracked for upload.');
console.log('NOTICE: This confirms packaging eligibility, not successful Android compilation or Android permission grants.');
