# TISVIKE — Batch 1A safety foundation (development only)
Base: main / afa2dd5 (v3.4.0), also supports the previous v3.5 integration where its changed anchors remain compatible. Does not push or commit. Do not deploy to real users on the basis of source checks.

## What changes
- Explicitly re-arm automatic monitoring after upgrade; live automatic monitoring uses the existing Kotlin foreground service instead of the JavaScript foreground-only timer. The native service now honours selected SMS/call options. The JavaScript motion drill remains non-dispatching. Existing approved screen layout and theme stay in place.
- Independent manual emergency execution and foreground drill gating, partial permission handling, disabled fall isolation. Native monitor stops if its cancellation notification is unavailable. Device-specific lock-screen behaviour remains to be verified.
- SMS sending uses explicit non-exported receipt receiver, separate sent/delivery callbacks per part, bounded persistent status log, generic spoken feedback (toggle in Safe Now) and notifications. Positive delivery requires a decodable success report for all parts; some networks provide no usable report. No automatic retransmission on uncertainty. No message body/phone number stored in receipt ledger. No claim of human reading.
- SOS GPS messages include fix age, timestamp, estimated accuracy, last-known label. Existing location grant reused; initial Android permission remains mandatory.
- Stop monitoring before contact edits; verify native contact count before updating UI. Native bridge rejects updates while armed. This is not full contact consent or encrypted-storage work.

## Install
Save the .cjs script in Downloads. Run it in the project root; it validates patch anchors, backs up touched files outside the repo, runs the existing source/unit tests plus new test:batch1, and rolls back on test failure. Native autolinking and Android build are separate checks.

## Test safely
1. Fresh dev APK, notification permission enabled; no personal emergency numbers for drills.
2. Native lock-screen TEST: arm while open, lock, shake in the 20-second window. Cancel using I AM OK. Repeat and let timeout finish; verify no SMS or calls. Test screen-off and battery saver. Test cancellation notification disabled: monitoring should refuse or stop.
3. Confirm selected SMS-only/call-only setting is honoured with consenting test recipient. For SMS, compare transmission, carrier receipt and actual recipient's phone. Try airplane mode and no default SMS SIM. Missing delivery report must not show delivered. Verify generic spoken outcome and disable speech toggle.
4. Verify native contacts cannot change while armed. Stop then remove test contact and re-arm; confirm removed contact receives nothing. Do not use a real distress event for testing.
5. Verify GPS age and accuracy in real test message. Without location permission, the native monitor requires setup; manual call/SMS fallback remains. Test permission revocation and stale fixes.
6. Verify manual SOS during a normal app operation and no regression of approved UI. Native and manual cross-trigger deduplication still needs a shared incident queue.

## Remaining
Full Android compile and physical-device tests; durable unified incident queue, cross-trigger deduplication, bounded retry policy and verified recipient acknowledgements; encrypted storage and consent; wake word and locked-screen conversation; two volume modes and global key limitations; journey lifecycle/tracking; online-only Waze; NetCore and relay. No carrier agreement or bypass. Existing service may be stopped by Android; does not work after force-stop, reboot or battery exhaustion. No test claims of real receipt or locked-screen operation.
