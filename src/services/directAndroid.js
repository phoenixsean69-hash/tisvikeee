import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { normalizePhone } from '../data/store';

// Native module is built into Tisvike's own APK, never included in Expo Go.
const NativeSafety = Platform.OS === 'android' ? requireOptionalNativeModule('TisvikeSafety') : null;
export function nativeReady() { return !!NativeSafety && Platform.OS === 'android'; }

export async function requestSafetyPermissions({ calls = false } = {}) {
  if (!nativeReady()) return { granted: false, reason: 'Install a Tisvike development APK; Expo Go cannot send SMS directly.' };
  const sms = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.SEND_SMS, {
    title: 'Allow Tisvike to send emergency texts?',
    message: 'When you explicitly enable automatic alerts, Tisvike may send texts to your saved contacts after a shake or possible fall and a cancellation countdown. Carrier SMS charges may apply.',
    buttonPositive: 'Allow', buttonNegative: 'No',
  });
  if (sms !== PermissionsAndroid.RESULTS.GRANTED) {
    return { granted: false, reason: 'Android did not grant SEND_SMS. Some installers and Android versions restrict direct SMS.' };
  }
  let callGranted = false;
  if (calls) {
    const phone = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CALL_PHONE, {
      title: 'Allow Tisvike to call a trusted contact?',
      message: 'If you enable automatic calling, Tisvike will start a call to your first saved trusted contact after an activated safety alert.',
      buttonPositive: 'Allow', buttonNegative: 'No',
    });
    callGranted = phone === PermissionsAndroid.RESULTS.GRANTED;
  }
  return { granted: true, callGranted };
}

export async function sendDirectSms(phone, message) {
  const to = normalizePhone(phone);
  if (!to) throw new Error('A trusted contact needs a valid mobile number.');
  if (!nativeReady()) throw new Error('Native SMS requires the Tisvike Android APK, not Expo Go.');
  if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.SEND_SMS) !== true)
    throw new Error('Android has not granted direct SMS permission.');
  return NativeSafety.sendDirectSms(to, message);
}

export async function placeDirectCall(phone) {
  const to = normalizePhone(phone); // Only trusted contact numbers, never emergency service shortcodes.
  if (!to) throw new Error('Add a valid, trusted contact before calling.');
  if (!nativeReady()) return Linking.openURL(`tel:${to}`);
  if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CALL_PHONE) !== true)
    throw new Error('Android has not granted automatic calling permission.');
  return NativeSafety.callDirect(to);
}
