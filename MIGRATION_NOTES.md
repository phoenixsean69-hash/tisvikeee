# Original Kotlin Tisvike vs. React Native Tisvike v2

The `tisvike_runnable.zip` reference used Kotlin, Jetpack Compose, local Room entities, Firebase, native services and screen classes. This Expo SDK 58 project intentionally replaces only the central user journey using JavaScript.

Implemented end-to-end locally: Profile contact storage, home details, native dialer and SMS composer, foreground GPS snapshot and share sheet, maps directions and taxi search, explicit journey/check-in records, basic safety guidance.

Deferred pending separate infrastructure and field testing: dispatch and booking; real-time safety monitoring; verified driver identities and sobriety; Firebase login and sync; SMS sent automatically in the background; background motion-based fall detection; Gemini assistant; camera bottle lookup.

Do not copy Kotlin `.kt` files into the JavaScript project or claim parity with all original features. The old project stays intact as a separate reference.
