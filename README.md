# Tisvike v3 — direct SOS / motion alert engineering prototype

Android-only React Native + JavaScript on Expo SDK 58, with a local Kotlin Expo module.

## What is implemented

- User-managed trusted contacts saved in AsyncStorage (same scheme as v2).
- Android direct SMS through SmsManager and direct **normal contact** calls through ACTION_CALL, when permissions/installer allow it.
- Manual SOS requires a confirmation dialog; if native SMS is unavailable/denied it opens the system SMS composer and the user must press Send.
- Explicit opt-in for motion alerts, off by default.
- Triple-shake candidate detection based on the phone accelerometer.
- Possible-fall heuristic: low acceleration then sharp impact then apparent stillness.
- 15-second visual cancel countdown on a detected candidate, and no SMS or call for Test Countdown.
- Auto-message to each saved emergency contact after countdown; optional call to the first contact.
- Last-known GPS included only if previously permitted and available, without delaying the request for a new fix.
- Logs per-contact request submission / failure locally; **no carrier delivery receipts**.
- All existing ride/contacts/home UI remains present.

## CRITICAL LIMITS

This is an engineering prototype, **NOT an assured emergency response system**. Detection is active only while the app is visible and the phone is awake/unlocked; it does not monitor while backgrounded, locked, or terminated. Detection can miss genuine falls or alert on drops, sports, vehicle movement, etc. Do not rely on it instead of emergency services.

`SmsManager` returning normally means Android accepted a request, **not** that the carrier delivered it or anyone received it. `ACTION_CALL` launching a call does not prove the call was connected. SMS may cost money. `SEND_SMS` is restricted on modern Android and may remain unavailable even with a development APK and runtime prompt. Dual-SIM devices must set a default SMS SIM. Native Android module cannot run inside Expo Go. The application does NOT automatically dial emergency service numbers; system emergency dialer is manual.

## Setup on Windows (from the ZIP)

1. Extract the package; open `Apply-Update.bat` beside the `Tisvike` folder. This backs up conflicting files and updates `C:\Users\nooklyweb\Documents\Tisvike`.
2. Install Node.js 22.13+ and run `npm install` followed by `npx expo install --fix` in project directory.
3. To get native Android abilities, run `Build-Android-APK.bat` (needs free Expo account, EAS Build account access and internet). You may alternatively install Android Studio and run `npx expo run:android --device` with an Android device attached.
4. Install the resulting development APK on a **physical Android phone**. Launch Tisvike via `Start-Tisvike.bat` and open the installed **Tisvike development build**, NOT Expo Go.
5. Open Profile, add a **consenting** test emergency contact. Only then enable automatic safety alerts and approve Android permissions.
6. On SOS screen, try `Test countdown (no SMS)` and cancel it. For real sending tests, get permission from the recipient and anticipate carrier charges.

## Rebuilding after native edits

Every change in `modules/tisvike-safety/android` or app permissions requires a **new development APK**. If a previously generated `android/` directory exists, back it up and use `npx expo prebuild --clean --platform android` before building to regenerate Android permissions and autolinking. JS/UI-only changes can reload via Metro.

## Tests

`npm run test:source`
`npm run test:logic`
`npm run test:safety`

These tests inspect source and synthetic sensor sequences; they are **not physical device verification or an Android Gradle compilation**. See `TEST_CHECKLIST.md` for supervised physical-device tests.


### v3.2 migration safety

Previous automatic SOS opt-in is intentionally reset when v3.2 is first installed. The lower gentle-shake threshold requires fresh user consent before any automatic messages/calls are attempted. Enable monitoring again in Profile only after using Motion test.
