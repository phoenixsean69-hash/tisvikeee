$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'TISVIKE v3.4 - LOCK-SCREEN TEST APK' -ForegroundColor Cyan
Write-Host 'Building a standalone preview APK, not Expo Go or a development-client APK.'
& npm.cmd install
if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
& npx.cmd expo install --fix
if ($LASTEXITCODE -ne 0) { throw 'Expo dependency alignment failed' }
foreach ($test in @('test:source','test:logic','test:safety','test:emergency','test:encoding','test:flows','test:native')) {
  & npm.cmd run $test
  if ($LASTEXITCODE -ne 0) { throw "Failed $test; refusing to build" }
}
& git add -- App.js app.json package.json src/screens src/data/store.js src/services modules/tisvike-safety scripts Build-Preview-APK.ps1
if ($LASTEXITCODE -ne 0) { throw 'git add failed' }
& node scripts/check-native-packaging.js
if ($LASTEXITCODE -ne 0) { throw 'Native source excluded from build; refusing to build' }
& npx.cmd eas-cli@latest build --platform android --profile preview --clear-cache
if ($LASTEXITCODE -ne 0) { throw 'EAS build failed. Check the EAS Android compilation log.' }
Write-Host 'EAS build completed. Install on a consenting test device and verify lock-screen behavior.' -ForegroundColor Green
