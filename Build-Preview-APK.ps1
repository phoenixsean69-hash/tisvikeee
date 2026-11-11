$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'TISVIKE v3.2 - standalone preview Android APK' -ForegroundColor Cyan
& npm.cmd install
if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
& npx.cmd expo install --fix
if ($LASTEXITCODE -ne 0) { throw 'Expo dependency alignment failed' }
& npm.cmd run test:source
if ($LASTEXITCODE -ne 0) { throw 'Source check failed' }
& npm.cmd run test:safety
if ($LASTEXITCODE -ne 0) { throw 'Safety logic check failed' }
& npm.cmd run test:emergency
if ($LASTEXITCODE -ne 0) { throw 'Emergency action tests failed' }
& npm.cmd run test:encoding
if ($LASTEXITCODE -ne 0) { throw 'Encoding check failed' }
& npm.cmd run test:native
if ($LASTEXITCODE -ne 0) { throw 'Tisvike native module is NOT being linked; refusing to build a broken APK' }
& node scripts/check-native-packaging.js
if ($LASTEXITCODE -ne 0) { throw 'Native Kotlin files excluded from Git/EAS upload; do not build' }
& npx.cmd eas-cli@latest build --platform android --profile preview --clear-cache
if ($LASTEXITCODE -ne 0) { throw 'EAS preview APK build failed; inspect cloud build log' }
