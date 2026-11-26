@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Build-Preview-APK.ps1"
if errorlevel 1 (
 echo.
 echo Build failed. Read the actual first compilation error above.
 pause
 exit /b 1
)
echo.
pause
