# TISVIKE Batch 1B — NetCore foundation
Base: 97eb457 (additions 55), Batch 1A + relay. Local patch only; no GitHub writes. Existing blue/white/orange UI retained. Adds Network diagnostics under More tools and removes the unrelated busy flag from the main SOS button.

## Implemented
- Native shared incident dispatcher for manual SOS and native motion timeout. TVP v1 local envelope (UUID, source, creation timestamp, version, P0 priority). This is not a complete network wire protocol or general priority scheduler.
- Bounded local metadata journal (100 incidents), synchronous commits, action-slot states and SMS receipt IDs; no additional retained message bodies, contacts or coordinates. Existing receipt ledger continues to track delivery separately. Native countdown cancellation and interruption are recorded. Same incident ID cannot be dispatched twice. Distinct triggers are NOT globally deduplicated. Existing native pending-check guard remains. The dispatcher serializes emergency requests within one process, not across devices.
- If storage fails, continue the current explicitly authorized emergency attempt using an in-memory guard; warn that history may be incomplete. An already submitted message cannot be recalled. Interrupted events are marked for review on next initialization, never automatically replayed.
- SMS submission failure does not stop the independent call attempt. Because a thrown Telecom request can be ambiguous, the new dispatcher attempts only the first trusted contact for calls, and reports uncertainty rather than automatically dialing additional contacts. Other manual call options remain. This intentionally changes the previous multi-contact call fallback.
- Android validated network status (Wi-Fi, cellular data, metered) and Waze online gate; Waze uses the active trip destination when one exists. Android validation is not proof that a specific server or Waze is reachable. No extra runtime permission prompts for network state.
- Native test mode never creates live dispatch records or sends messages. Existing user permission and consent requirements remain. New native APK required.

## Not implemented in this foundation
Persistent unsent payload/replay queue, cross-trigger incident correlation, general P0-P4 scheduler, safe SMS retransmission after definitive carrier errors, HTTPS reachability probing/failover, remote background journey tracking, Nearby relay and voice assistant. These require additional implementation and device validation. No claim of guaranteed SMS delivery or safety.

## Apply and test
Installer checks unique source anchors, saves backups outside the repo and rolls back on any regression-test failure. It runs nine prior npm checks plus test:netcore. A fresh Android development APK is necessary; native compile and physical-device tests were not performed in this environment.

1. Stop Metro. Run installer in project root; inspect output. Build new dev APK.
2. In More tools > Network diagnostics, compare internet status to Android with Wi-Fi/data on and off. Waze must refuse an unvalidated connection. Confirm destination matches the active journey when set.
3. Native TEST mode: test lock-screen countdown and cancellation. Verify no SMS or calls, and no new live incident. Do not use real emergency contacts for drills.
4. With consenting test contacts only and known charges, separately test a manual SOS and native approved test scenario with one real transmission at a time. Verify the incident journal, receipt ledger and actual recipient. Try SMS-only and call-only through native settings. Check voice outcome from Batch 1A.
5. Interrupt the native check before dispatch in a controlled test. After reopening, confirm cancelled or interrupted review state if it was a live check. Do not deliberately trigger a real alert for crash testing; use the pure tests for interrupted state and storage failure.
6. Do not rely on automatic monitoring for actual safety until physical-device validation. Use ordinary phone emergency options when needed.

Optional JVM tests (requires JDK and Kotlin compiler):
```
kotlinc modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/IncidentCore.kt scripts/netcore/IncidentCoreTest.kt -include-runtime -d netcore-test.jar
java -jar netcore-test.jar
```
