$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'TISVIKE - Android development APK via EAS' -ForegroundColor Cyan
Write-Host 'An Expo account and internet access are required for the cloud build.' -ForegroundColor Yellow
& npm.cmd install
if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
& npx.cmd expo install --fix
if ($LASTEXITCODE -ne 0) { throw 'Expo package version alignment failed.' }
& npm.cmd run test:source
if ($LASTEXITCODE -ne 0) { throw 'Source check failed.' }
& npm.cmd run test:safety
if ($LASTEXITCODE -ne 0) { throw 'Motion detector tests failed.' }
& npm.cmd run test:native
if ($LASTEXITCODE -ne 0) { throw 'Expo native autolinking check failed; no APK requested.' }
& npx.cmd eas-cli@latest build --platform android --profile development
if ($LASTEXITCODE -ne 0) { throw 'EAS build did not succeed. See the build log; there is no APK yet.' }
