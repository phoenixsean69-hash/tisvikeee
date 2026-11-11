# Tisvike v3 — supervised device test checklist

Use a physical Android device with a SIM, mobile credit, and a consenting test contact. Do **not** trigger fake emergency calls or send tests to public emergency numbers.

- [ ] Install custom development APK; do not open Expo Go.
- [ ] Confirm all Home, Ride, SOS, and Profile screens render.
- [ ] Save a valid trusted contact; close/reopen the app and confirm it remains.
- [ ] SOS > Test countdown; verify 15-second counter and Cancel, **NO SMS sent**.
- [ ] With no permission, verify manual SOS falls back to SMS composer.
- [ ] Grant Android SEND_SMS if available; verify manual SOS offers a confirmation.
- [ ] Send **one** real test SMS to a consenting contact. Verify receipt on their phone. UI status alone is insufficient.
- [ ] If a dual SIM phone, set preferred SMS SIM; repeat on both phone configurations as applicable.
- [ ] Enable motion alerts; shake phone hard 3 times while app stays in foreground. Verify countdown appears. Cancel.
- [ ] Test motion cancellation while app loses focus. Confirm no unwanted send.
- [ ] Test a **synthetic** fall using `npm run test:safety`. Do NOT cause an actual human fall to test.
- [ ] If simulating phone drop, use safe padded equipment and record false positives. Never rely on a single test.
- [ ] Enable optional auto-call only to a consenting trusted contact; verify placement, cancellation, failure states.
- [ ] Disable automatic alerts and verify movement does not trigger.
- [ ] Lock screen and background the app; confirm it does **not** falsely advertise continuous monitoring.
- [ ] Test SMS permission denial, no SIM, no credit, airplane mode and GPS unavailable.
- [ ] Verify no alert is marked “delivered” simply because Android accepted a request.

Block production release until device builds, phone/network behavior, security review, sensor false-positive/false-negative testing and safety UX validation are complete.
