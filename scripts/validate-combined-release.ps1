param([int]$Runs=3)
$ErrorActionPreference='Stop'
if (!(Test-Path '.\app.json') -or !(Test-Path '.\backend\core\index.js')) { throw 'Run from Tisvike project root.' }
$tasks=@('test:source','test:encoding','test:native','test:logic','test:safety','test:emergency','test:flows','test:netcore','test:relay')
for($i=1;$i -le $Runs;$i++) {
  Write-Host "Validation pass $i/$Runs"
  foreach($t in $tasks) { npm run $t; if ($LASTEXITCODE -ne 0) { throw "$t failed" } }
  node .\backend\core\test-ride-booking.mjs; if ($LASTEXITCODE -ne 0) { throw 'Booking tests failed' }
  node .\backend\core\test-commerce.mjs; if ($LASTEXITCODE -ne 0) { throw 'Commerce tests failed' }
  node .\scripts\test-ways.mjs; if ($LASTEXITCODE -ne 0) { throw 'Ways tests failed' }
  # TISVIKE_OFFLINE_JOURNEY_V1
  node .\scripts\test-offline-ways.mjs; if ($LASTEXITCODE -ne 0) { throw 'Offline Ways tests failed' }
  # TISVIKE_SMS_FIRST_V1
  node .\backend\core\test-sms-trips.mjs; if ($LASTEXITCODE -ne 0) { throw 'SMS trip tests failed' }
  node .\scripts\test-pickup-sms.mjs; if ($LASTEXITCODE -ne 0) { throw 'SMS protocol tests failed' }
}
Write-Host 'All requested source and simulated tests passed. Android compilation, live Appwrite, live route service, and device tests remain separate.'
