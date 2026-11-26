# Tisvike v3.1 - fix for missing native module / motion testing

## What the v3 behavior means
The message **unavailable in Expo Go** was an incorrect hardcoded description for ANY missing `TisvikeSafety` native module. It does not prove Expo Go is running. In v3 the motion listener was also disabled unless direct SMS could be enabled, so shaking never reached the detector.

## What's fixed
- Motion test mode is independent of SMS and direct calling; it cannot send messages or calls.
- The SOS/Profile screens show native module status accurately.
- Profile shows real accelerometer sample counts while motion test mode is active.
- Separate build preflight checks Android Expo Autolinking for the `TisvikeSafetyModule` class and stops if missing.
- Release shrinker keep rule for the custom native class.
- Version bumped to 3.1.0 / Android versionCode 31.

## Test the sensor first
Open Profile > Motion test only - no SMS. Return to SOS and shake the phone 3 separated times within 4 seconds. Look for the countdown (can be cancelled); no SMS will be sent in test mode. Profile sensor samples should increase while app is in foreground.

## Test automatic SMS later
Only once the native SMS bridge reports loaded, save a consenting contact and enable automatic SOS. Android SMS permission may remain restricted. Use test SIM, check carrier charges and verify the SMS is received on another phone. Do not use emergency-service numbers in these tests.

## Build
Run `Build-Preview-APK.bat` for an independent standalone APK. Do not open Expo Go. For a dev build, run `Build-Android-APK.bat` instead. The native code must be freshly built; reloading JavaScript cannot add a native module to an older APK. To preserve app data, install the updated package over your existing installation without uninstalling if Android signing allows it.

**Limitations**: No locked-screen/background detection. Fall detection is experimental, not validated medical hardware. A successful module link does NOT prove SMS is allowed. The app does not verify message delivery.
