# Tisvike v3.4.0 — dark makeover

Base: 464b2843fdb1ba66d88bfded491d2bfb3ed39257 (main).
This is an update, not a new app. No backend or Kotlin changes. All existing app data and safety consent are retained. Existing tests are run by installer; it rolls back on failure. Backups are created beside the project, not in the Git working tree. New icon artwork is original SVG converted to PNG for React Native Image without a new native dependency. Existing system font retained. Native launcher icon/background require rebuilding the APK.

## Run
Use PowerShell in C:\Users\nooklyweb\Documents\Tisvike, run the downloaded .cjs using node and then `npx expo start --dev-client --clear`. The installer must match the original source revision, including saved icon assets. It refuses conflicting edits rather than overwriting them. For a dry run, append `--check-only` after the project path. No push.

## Feature scope
- New dark Home, Ride, Safe Now, shared UI, profile shortcuts, Smart Facts and loading screen.
- Working timer: local deadline, start/pause/reset, persists using existing store; no background notifications or BAC estimates.
- Waze destination handoff, WhatsApp handoff for known drivers, confirmation checklist, keyboard-dictated or typed command routing with confirmation.
- GPS foreground watch local to screen, explicit sharing of a single snapshot; no remote live tracking or server.
- Emergency SMS composer, existing native call/SMS, motion test, experimental lock-screen monitor, and privacy page. No fake success states.
- Volume-down hardware shortcut is planned only, with a manual call alternative; no registered verifier backend or dedicated lock-screen launch widget.

## Physical device test checklist
- Open all screens using Home and More tools; verify scrolling, text and contrast at 360/400 dp and with large text.
- Add a consenting test contact and driver, save a destination, reopen app and confirm data persists. Request pickup and check confirmation and SMS result wording.
- Start/pause/reset timer, exit/reopen app, verify remaining time. No claim that timer proves sobriety.
- Test Waze and WhatsApp handoffs on a device with the apps installed; verify links and recipient. Use keyboard dictation, review and confirm supported commands.
- Test GPS permission denial, foreground watch and stop on background; share only with a consenting contact.
- Test SMS composer cancellation, actual message receipt (with permission), manual SOS consent, dry-run shake/fall test and locked-screen test only. See original TEST_CHECKLIST.md. Do not rely on this as an emergency response service.
- No physical-device or Android compilation performed when producing this update.
