# Tisvike v3.4 - Real-device test checklist

Use a consenting personal test contact and a SIM that can send normal SMS. **Never test with emergency service numbers.**

## A. Data and UI (no messages)

- [ ] Update installs over the old version; existing contacts remain.
- [ ] Profile > Pin a destination on map: choose GPS, name it "Home"; save.
- [ ] Pin a second place on the map and name it "Campus"; both appear as large buttons on Ride.
- [ ] Restart app; both labelled locations persist and their coordinates are correct.
- [ ] On Ride, tap a place, then a trusted driver; the chosen labels are visually obvious.
- [ ] Confirm pickup with GPS permission intentionally denied: no fabricated position should be sent.

## B. Lock screen (SAFE DRY RUN, NO SMS OR CALL)

- [ ] Disable old foreground Motion test only.
- [ ] Tap Profile > Test with screen locked (NO SMS).
- [ ] Grant location and notification permissions; confirm persistent Tisvike TEST notification.
- [ ] Lock the phone; make three light back-and-forth shakes (no physical falling).
- [ ] Confirm voice check and lock-screen notification appear.
- [ ] Tap I AM OK on lock-screen notification; no SMS or call must occur.
- [ ] Repeat, do not respond for 15 seconds; test-finished notification must say no SMS or calls. Check recipient phone to confirm none arrived.
- [ ] Stop monitor; persistent notification disappears.
- [ ] Reboot the phone; monitor must not silently start by itself.

## C. Ride pickup (consenting driver)

- [ ] Grant foreground location and SMS access if allowed.
- [ ] Pick saved place and driver; confirm request.
- [ ] Request uses the *current pickup* Google Maps link, and a separately labelled destination pin link.
- [ ] Voice requests: "Stay where you are". If direct SMS is denied, SMS composer opens and user must press Send.
- [ ] Driver receives the text and independently confirms availability; do not treat app as booked.

## D. Manual SOS then call (consenting test contact only)

- [ ] Add a test emergency contact, permit SMS and calls.
- [ ] SOS > Text + call for pickup; confirm the intended action.
- [ ] Recipient receives an SMS beginning "Please come pick me up, I'm at ..." and an accurate coordinate/link, where GPS available.
- [ ] Observe that call was **requested after SMS submission**, not that delivery/answer was proved.
- [ ] Deny SMS permission: verify manual fallback is clearly explained; no success claim without a delivered message.

## E. LIVE lock-screen mode - only after A-D pass

- [ ] Explicitly enable Start REAL SMS + call monitor with a consenting contact.
- [ ] Confirm 'LIVE ACTIVE' is shown; lock the phone and trigger a controlled triple shake.
- [ ] Cancel within 15 seconds; verify neither SMS nor call occurs.
- [ ] Let countdown expire **only with test contact consent**; check SMS receipt and call attempt on recipient's phone.
- [ ] Test with screen locked longer than 10 minutes and on battery power. Check whether the persistent notification/service survives and whether Android battery management interferes.
- [ ] Test in airplane mode and with location disabled. App must not invent coordinates and must report failure.
- [ ] Test after force-stopping app. It must not claim monitoring is still active.

## Release blockers

Crashes, sent messages after cancellation, wrong contact selection, GPS mismatches, false "delivery confirmed" claims, or unexplained monitoring termination are blockers. This is not ready to serve as a dependable safety system until a wider device and false-alarm testing program passes.
