# Tisvike v3.4 - Saved destinations and lock-screen monitor

This is an incremental **Android** update for the existing React Native/Expo SDK 58 Tisvike project. It does not replace the user's contacts or local settings.

## New features

- **Saved places**: Set up labelled GPS coordinates (Home, Campus, Auntie) before going out. Profile > Pin a destination on map. Touch an OpenStreetMap pin or use live GPS. Map tiles need internet; manual GPS coordinates are also supported.
- **Low-effort ride**: Tap a saved place, then tap a named trusted driver. One confirmation requests a current GPS location and prepares a Google Maps pickup request. When direct Android SMS is permitted, Tisvike requests that Android send it. Otherwise, the user must press Send in the SMS composer. A native voice request says "Stay where you are." A driver **must** confirm directly; there is no taxi dispatch, live driver tracking or verified sobriety.
- **Manual SOS**: Explicit confirmation asks for an SMS to saved emergency contacts with text starting "Please come pick me up, I'm at ..." plus coordinates/Maps link when recent GPS is available. SMS requests occur **before** a trusted-contact call attempt. No delivery or connection is guaranteed. Manual SMS composer fallback remains.
- **Lock-screen native motion**: A manually started Android foreground service has a persistent notification, holds a partial wake lock (battery cost), samples the accelerometer, plays the supplied `safety-confirm.mp3`, and shows an I AM OK notification action. After 15 seconds with no cancel, it requests SMS first, followed by a call. The native service **may be killed by Android or the manufacturer's battery controls**. It does not restart automatically after reboot or force stop.
- **Lock-screen dry-run**: TEST ONLY mode follows the same native sensor/audio/notification path but **cannot** send SMS or make calls. Use this first.

## Safety and privacy

- This is a **safety-system test build**, not a certified emergency response service.
- Shake thresholds are heuristics; normal handling may cause false alarms, and actual falls may be missed.
- The native monitor operates only after the user starts it while the app is visible and required permissions are granted. A persistent Android notification is shown while active. Device restrictions, battery optimization and OS updates may stop it.
- `SEND_SMS` is a restricted Android permission; a request can be rejected. `CALL_PHONE` is also subject to Android restrictions. A "requested" call is not a connected or answered call. A "submitted" SMS is not proof of delivery.
- The location attached to an SOS is the most recent trustworthy fix available (at most 10 minutes old); if none is available, the message explicitly says GPS is unavailable. No fake position is inserted.
- Contacts and saved destination coordinates are stored **unencrypted** in local app storage. Do not store sensitive personal data if the phone is shared.
- No real emergency service shortcodes are called directly. Test only with consenting personal contacts.
- Lock-screen monitoring and GPS can increase battery use.

## Applying the update on Windows

1. Back up `C:\Users\nooklyweb\Documents\Tisvike` if it contains additional custom changes.
2. Extract the ZIP in Downloads. Double-click `Apply-Update.bat` in the extracted directory.
3. The updater backs up individual overwritten files into `Documents\Tisvike\Backups\Before_v3_4_<timestamp>` before copying them.
4. It installs and aligns Expo SDK 58 dependencies, runs source/logic checks, verifies native autolinking and Git inclusion of the Kotlin service and audio.
5. Run `C:\Users\nooklyweb\Documents\Tisvike\Build-Preview-APK.bat`. This requires an Expo account, internet and Git. The preview APK intentionally does **not** use Expo Go or the dev-menu gesture.
6. Install the new preview APK **over** the old one if the package ID/signature allows it. Uninstalling could erase saved contacts and places.
7. Follow `V34_TEST_PLAN.md` before enabling real automatic actions.

## Additional services

- Expo native module: `modules/tisvike-safety/` (Kotlin).
- OpenStreetMap/Leaflet in WebView for user-selected pins. This online map picker requires access to tile and script hosts; GPS/manual coordinates remain a fallback. OSM is not Google Maps itself; Google Maps links are generated for saved destinations and pickup positions.
- No server, dispatch backend, live transport provider or authentication system added.

## Build verification

Static JS/JSX checks and pure source/logic tests can run here, but native Android compilation, voice playback, notifications, SMS delivery and locked-screen detection **must be verified on a physical Android device**. The source package does not include a pre-built APK.
