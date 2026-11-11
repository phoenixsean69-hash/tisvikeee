# Expo SDK 58 notes

This build uses Expo SDK 58 and React Native 0.88.1. It explicitly includes babel-preset-expo, expo-location, expo-sms and AsyncStorage.

If `transformFile` errors return, stop Metro and try:

```powershell
cd "$env:USERPROFILE\Documents\Tisvike"
npm install
npx expo install --fix
npm run test:source
npm run test:logic
npx expo start --clear
```

If dependency installation is still inconsistent, **back up the project** and remove only `node_modules` and `package-lock.json`, then rerun `npm install` and `npx expo install --fix`.

Expo Go cannot run background GPS services and is not a production emergency app. A separate development build is needed for advanced native integrations.
