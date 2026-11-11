$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host ''
Write-Host 'TISVIKE v2 - local functional MVP' -ForegroundColor Cyan
Write-Host ('Project: ' + $PSScriptRoot)
Write-Host ''
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw 'Install Node.js 22+ from https://nodejs.org/ and reopen PowerShell.' }
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'npm is missing: reinstall Node.js.' }
$major = [int](& node -p "process.versions.node.split('.')[0]")
if ($major -lt 22) { throw 'Node.js 22 or newer is required.' }
$requiredModules = @('expo', 'babel-preset-expo', 'expo-location', 'expo-sms', '@react-native-async-storage/async-storage')
$needsInstall = -not (Test-Path package-lock.json)
foreach ($module in $requiredModules) {
  if (-not (Test-Path (Join-Path $PSScriptRoot ('node_modules/' + $module + '/package.json')))) { $needsInstall = $true }
}
if ($needsInstall) {
  Write-Host 'Installing/updating Expo SDK 58 project dependencies...' -ForegroundColor Yellow
  & npm.cmd install
  if ($LASTEXITCODE -ne 0) { throw 'npm install failed. Check internet connectivity and retry.' }
  & npx.cmd expo install --fix
  if ($LASTEXITCODE -ne 0) { throw 'Expo dependency repair failed.' }
}
Write-Host 'Running source checks...' -ForegroundColor Cyan
& npm.cmd run test:source
if ($LASTEXITCODE -ne 0) { throw 'Source checks failed.' }
& npm.cmd run test:logic
if ($LASTEXITCODE -ne 0) { throw 'Logic checks failed.' }
Write-Host 'Expo Go SDK 58 is required. Scan the QR code on a physical phone.' -ForegroundColor Green
Write-Host 'SMS opens the phone messaging app and requires a manual Send.' -ForegroundColor Yellow
Write-Host 'No driver dispatch, automatic SOS, or background tracking is provided.' -ForegroundColor Yellow
& npx.cmd expo start --clear
if ($LASTEXITCODE -ne 0) { throw 'Expo exited with an error.' }
