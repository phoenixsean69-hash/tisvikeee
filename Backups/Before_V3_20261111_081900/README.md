# Tisvike v2 — local functional MVP (React Native / Expo SDK 58)

Tisvike is an Android-first, low-distraction app for helping a person arrange safe transport or get help. The **working features** in this build use built-in phone apps and device APIs. It is not an emergency dispatch service.

## Works in this build

- Add and remove emergency contacts and trusted drivers. Their names and phone numbers persist on the device using AsyncStorage.
- Save a home destination and a user-entered local emergency phone number.
- Open a call to a saved person in the phone dialer. A call must still be placed and connected by the user and network.
- Prepare an SMS for all saved emergency contacts using the native messaging app. The user must tap Send; Android cannot report reliable SMS delivery status to this app.
- Request one-time foreground GPS coordinates with permission and share a Google Maps link using Android's share sheet.
- Open Google Maps directions to a typed destination or show nearby taxi search results. No booking or dispatch is made.
- Contact a trusted driver by dialer or prefilled SMS request. No sobriety, identity, or availability verification.
- Start/end a journey log on the phone; save check-in timestamps locally. Check-in opens the SMS composer if an emergency contact is saved.
- Use offline, rule-based safety guidance and change the app's white/blue/orange/red appearance.

## Not included — do not claim these are working

- Actual booking, driver dispatch, GPS location sharing in the background, payments, verification of driver identity or sobriety.
- Automatic SOS transmission, confirmed SMS delivery, crash/fall detection, real-time monitoring by a safety operations center.
- An AI service, cloud sync or a remotely monitored emergency response system.

### Install / upgrade on the Windows PC

**Recommended:** Extract the parent ZIP to **Downloads**, then double-click `Apply-Update.bat`. It targets `C:\Users\nooklyweb\Documents\Tisvike` by using your Windows user profile path; it creates source backups before changing files. It does NOT overwrite or remove your existing `node_modules` directory. It installs dependencies and runs tests.

**Clean install:** Copy the `Tisvike` folder to your Documents folder, run `Start-Tisvike.bat`. Back up any existing folder first.

Manual start:

```powershell
cd "$env:USERPROFILE\Documents\Tisvike"
npm install
npx expo install --fix
npm run test:source
npm run test:logic
npx expo start --clear
```

Scan the QR code using Expo Go **SDK 58** on a physical Android phone. Node.js 22+ recommended. Location and SMS need a physical Android phone with permission and suitable phone apps; they may not work in emulators or on some devices.

## First-use checklist

1. Open **Profile**, add one emergency contact and one trusted driver (different roles), and save your home destination.
2. Close/reopen Expo Go; confirm your saved information remains.
3. Test **Call trusted contact**. Check that the dialer shows the correct number — do not make an unwanted test call.
4. Tap **Text my contacts**. It should open a real draft. Use only a consenting test recipient before pressing Send.
5. Tap **Share my location**. Grant foreground location permission, then confirm the share panel offers a valid Google Maps link. Do not send it to an unintended person.
6. Open **Get me home**, check the map directions and driver request drafts. Start a journey *only after* arranging real transport outside the app.
7. Test **I'm safe** check-in and **End journey**. Confirm the app never incorrectly claims an SMS was delivered.

## Privacy

Contacts, the saved destination and journey/check-in records are stored **unencrypted on this device** in AsyncStorage. Do not use this version for sensitive operational deployments. GPS snapshots remain in memory unless the user explicitly shares them through another app; the external app then controls its own handling. No cloud account is connected.

## Developer notes

Existing Kotlin code remains a separate reference implementation in `tisvike_runnable.zip`. React Native source is a new implementation, not a direct conversion of native services. To add background fall detection, automatic emergency messaging or verified dispatch, create a separate security-reviewed native build and complete field tests, permissions, provider contracts and incident handling procedures.
