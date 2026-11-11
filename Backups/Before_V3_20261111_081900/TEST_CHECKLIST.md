# Tisvike v2 — real-device acceptance checklist

Environment: Android phone, Expo Go SDK 58, an SMS app, a location-enabled connection, Node.js 22+.

- [ ] App launches without Metro errors and shows Home / Ride / SOS / Profile.
- [ ] All pages are accessible using bottom navigation and Android Back.
- [ ] Profile accepts a valid phone number and rejects invalid or duplicate numbers.
- [ ] Contacts and drivers are still present after restarting Expo Go.
- [ ] Saved home destination and appearance settings survive restart.
- [ ] SOS with zero contacts explains how to add a contact; no success claim.
- [ ] SOS with a consenting test contact opens native SMS composer with the right number.
- [ ] Cancelled SOS is not shown as delivered; actual delivery is never guaranteed.
- [ ] Direct call action opens Android dialer with the selected number.
- [ ] Share my location requests permission, and with permission opens the native share sheet with a clickable Maps URL.
- [ ] Denied location permission produces a clear message, without crashing app.
- [ ] Find nearby transport opens real Maps search; no fake fare/ETA displayed.
- [ ] Saved trusted driver can be called or sent a ride-request draft.
- [ ] Starting a journey persists its destination and start time across app restarts.
- [ ] Check-in records the event and opens SMS draft for contacts, if present.
- [ ] End journey requires confirmation and removes local active journey state.
- [ ] No button claims a driver was booked, someone was alerted automatically, or a call connected.

**Report failures with:** the exact button, Android version, whether location/SMS permission was allowed, and the Metro console error. Do not test actual emergencies. Use consented test phone numbers only.
