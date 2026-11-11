$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'TISVIKE v3 - safety development build (NOT Expo Go)' -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Install Node.js LTS and reopen PowerShell.' }
$major = [int](& node -p "process.versions.node.split('.')[0]")
if ($major -lt 22) { throw 'Node.js 22.13+ required.' }
if (-not (Test-Path 'node_modules/expo/package.json')) {
    & npm.cmd install
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
}
& npm.cmd run test:source
if ($LASTEXITCODE -ne 0) { throw 'Source check failed.' }
& npm.cmd run test:logic
if ($LASTEXITCODE -ne 0) { throw 'Logic check failed.' }
& npm.cmd run test:safety
if ($LASTEXITCODE -ne 0) { throw 'Motion test failed.' }
Write-Host 'Open the Tisvike custom development APK, not Expo Go.' -ForegroundColor Yellow
& npx.cmd expo start --dev-client --clear
if ($LASTEXITCODE -ne 0) { throw 'Expo failed. Review errors above.' }
