# TISVIKE consolidated mobile integration

Scope: additive to M04D, based on remote commit 4c86154 and the 8:56 presentation recording. It is not a production release of a ride-hailing service. No Appwrite resources are changed by this installer. No secrets or evidence are included.

## Included
- Existing general-user home, ride, profile, emergency, Waze, fall, shake, timer, facts and account cache unchanged. Existing driver dashboard and four demo ride states unchanged, with a new registration entry.
- Register My Vehicle: 12 fields, five different camera JPEGs, exact six-page PDF (page 1 selectable registration labels, pages 2–6 labelled raster evidence). Applicant exports via device share sheet to an authorized pickup manager who imports through existing V0.11 portal. No automatic submission, receipt or approval. No identity in AsyncStorage; camera/PDF files are temporary app-cache files and cleaned on form exit where possible. OS/process death can leave cache files; shared copies outside Tisvike cannot be recalled. Use fictional data until evidence handling, retention and permissions are reviewed. No real identity upload in this patch.
- Dedicated microphone: opt-in system speech recognition, existing command review and confirmation preserved. Speech service availability and network requirements vary. No always-on listening.
- Safe Now Android app widget opens existing SOS screen, never dispatches on its own, respects normal lock/authentication. Home screen supported by compatible launcher; keyguard category requested but availability depends on device OS/host. It does not provide a universal lock-screen emergency call.
- Separate foreground volume-down call arm, expires in 30 seconds, two-second hold, test mode does not place a call, clears on focus loss/navigation and consumes once. Disallowed while safety monitoring is on. Existing shake arm unchanged when call shortcut is not armed. No global interception or background/locked hardware capture.
- Report a concern opens system share with explicit recipient choice; not a submitted complaint ticket.
- Existing private development relay adapted to active user trips, with selected trusted contact and foreground-only updates. Requires configured HTTPS development relay and explicit start; not production infrastructure. Link expires after 30 min, and failed revocation may expose last point until expiry. Does not run in background or on lock screen.

## Setup
Run installer --check, then without --check. Installs compatible Expo image picker and sharing modules, pinned pdf-lib and Expo SDK 58 speech recognition. An internet connection is required for dependency install and EAS. New native modules/widget/volume handler require a fresh EAS development APK; don't start the new JS on old APK. Build with `npx eas-cli build --platform android --profile development` then install the result and `npx expo start --dev-client --clear --tunnel`. This uses normal managed EAS prebuild; if Android native project is tracked or included in EAS upload, regenerate/merge native changes before build. No Git push.

## Acceptance testing on physical Android
1. Existing M04D login cache online -> airplane mode -> reopen with an embedded preview APK; preserve roles/SOS. General UI unchanged.
2. Driver dashboard -> Register My Vehicle -> all 12 fields -> five different specimen photos -> export PDF -> manager imports using existing verifier portal, checks fields and all evidence. Registry acceptance remains awaiting final verification.
3. Tap microphone, say 'get me home', review transcript, continue to expected screen; no unintended call/SOS. Deny permission and verify typed fallback.
4. Add Safe Now widget from Android launcher; tap, ensure opens SOS screen without dispatch, including after locked launch if device supports lock widgets. No unlock bypass.
5. Stop motion monitoring, open Volume tool, select consenting test contact, arm safe test, hold volume-down 2s. No call. Test expiry/cancel/navigation/focus loss. For real call test obtain recipient consent and confirm telecom permissions. Re-enable existing shake/fall only after separate tests.
6. Start a trusted trip and private relay session with consenting contact, navigate across screens, observe latest point in second device. End journey, confirm link revoked or expired. Check pause when backgrounded.
7. Report a concern -> share privately to authorized staff; UI never says delivered. Test offline SMS with cellular service and native journal as before.

## Not implemented / release blockers
The verified marketplace cannot safely go live merely from a mobile patch. The registry's acceptance status is not final identity/ride eligibility. The existing verifier web repo was not readable via GitHub; the V0.11 handover is the source contract, not live permission verification. The following require server-enforced implementation and cloud/portal changes:
- Direct mobile evidence upload and server-issued submission ID, restricted per-file ACLs, applicant/account ownership, deduplication and retention.
- Registered-verifier confirmation code (expiring one-time challenge, hashed, server-issued, attempt limits, authenticated verifier, audit and explicit final approval). WhatsApp is a transport for a code, not proof of identity. Do not grant verified status based on self-report or registry acceptance.
- Real ride dispatch, driver availability and journey states with atomic assignment and server role/eligibility checks, contact consent, fare records; preserve current approved driver screens for integration.
- Production live location session authentication, background location opt-in/foreground-service policy, stale data indicators, revocation and retention.
- Complaint inbox, case IDs, staff escalation workflow and audit; no fake ticket status.
- Payments, 15% commission ledger, premium and establishment billing (real provider, reconciled webhooks, refunds and actual policy). No fabricated fares or earnings.
- Device-supported locked-screen access and reliable locked triple shake/volume behavior are subject to Android limitations. Current lock monitoring remains opt-in and prior shake arm required.

Test source anchors and native source checks are not actual device tests. The installer runs the existing tests, generates a real six-page test PDF with fictional JPEGs, and backs up touched files. On rollback restore package lock and run npm ci if installed dependency tree changed. Build and verify before distributing any real safety feature.
