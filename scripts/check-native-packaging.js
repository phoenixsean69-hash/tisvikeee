/* Prevent EAS packages that silently omit native code or the lock-screen audio. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const required = [
  'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/TisvikeSafetyModule.kt',
  'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/SafetyActions.kt',
  'modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/SafetyMonitorService.kt',
  'modules/tisvike-safety/android/src/main/AndroidManifest.xml',
  'modules/tisvike-safety/android/src/main/res/raw/safety_confirm.mp3',
];
const errors = [];
for (const f of required) if (!fs.existsSync(path.join(root,f))) errors.push('Missing: '+f);
for (const ignoreFile of ['.gitignore','.easignore']) {
  const f=path.join(root,ignoreFile);
  if (!fs.existsSync(f)) continue;
  if (/^\s*(?:\*\*\/)?android\/[ \t]*$/m.test(fs.readFileSync(f,'utf8')))
    errors.push(ignoreFile+' ignores nested modules/.../android/. Anchor to /android/.');
}
function git(args) {return spawnSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true});}
if (git(['rev-parse','--is-inside-work-tree']).status !== 0) errors.push('Initialize Git: git init');
else for (const f of required) {
  if (!fs.existsSync(path.join(root,f))) continue;
  const ignored=git(['check-ignore','-v','--no-index','--',f]);
  if (ignored.status===0) errors.push('Ignored native source: '+ignored.stdout.trim());
  const staged=git(['ls-files','--error-unmatch','--',f]);
  if (staged.status!==0) errors.push('Stage native file before EAS: git add -- "'+f+'"');
}
const cfgPath=path.join(root,'modules/tisvike-safety/expo-module.config.json');
if (!fs.existsSync(cfgPath)) errors.push('Missing Expo module registration');
else if (!(JSON.parse(fs.readFileSync(cfgPath,'utf8')).android?.modules||[]).includes('expo.modules.tisvikesafety.TisvikeSafetyModule'))
  errors.push('Incorrect Expo module registration');
if (errors.length) {for(const e of errors)console.error('FAIL:',e);process.exit(1)}
console.log('PASS: native Kotlin, Android service manifest, alarm audio and Git packaging source paths are included.');
console.log('NOTICE: Android compilation, permission grants, and real locked-device behavior are still unverified.');
