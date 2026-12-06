import { Linking, Share } from 'react-native';
import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { normalizePhone, normalizeDialNumber } from '../data/store';

export function locationLink(coords) {
  if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) return '';
  return `https://www.google.com/maps/search/?api=1&query=${coords.latitude.toFixed(6)}%2C${coords.longitude.toFixed(6)}`;
}

export async function currentPosition({ quick = false } = {}) {
  // Emergency fast path never blocks on a location permission dialog.
  let permission=await Location.getForegroundPermissionsAsync();
  if (!quick && permission.status!=='granted' && permission.canAskAgain!==false) permission=await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    if (quick) return null;
    throw new Error('Location permission was not granted. You can still make calls or send a message without GPS.');
  }
  const last = await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 1200 });
  if (last?.coords) return last;
  if (quick) return null;
  return await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
}

export async function openPhone(number) {
  const cleaned = normalizeDialNumber(number);
  if (!cleaned) throw new Error('A valid phone number is required. Add one in Profile.');
  await Linking.openURL(`tel:${cleaned}`);
  return true; // Opens a dialer; this does not prove that a call connected.
}

export async function openSms(recipientNumbers, message) {
  const phones = (recipientNumbers || []).map(normalizePhone).filter(Boolean);
  if (!phones.length) throw new Error('Add a trusted contact with a valid phone number first.');
  if (!(await SMS.isAvailableAsync())) throw new Error('SMS is unavailable on this device. Try a physical Android phone with an SMS app.');
  return await SMS.sendSMSAsync(phones, message);
  // On Android, SMS response is typically 'unknown', NOT proof of delivery.
}

export async function shareText(message) {
  return await Share.share({ message });
}

export async function openDirections(destination) {
  const point = destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lon)
    ? `${destination.lat.toFixed(6)},${destination.lon.toFixed(6)}` : typeof destination === 'string' ? destination.trim() : '';
  if (!point) throw new Error('Choose a saved place first.');
  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(point)}&travelmode=driving`;
  await Linking.openURL(url);
}

export async function findNearbyTransport() {
  await Linking.openURL('https://www.google.com/maps/search/?api=1&query=taxi%20near%20me');
}

export function composeSafetyText(prefix, position) {
  const link = locationLink(position?.coords);
  const accuracy = position?.coords?.accuracy;
  const approximation = Number.isFinite(accuracy) ? ` (approx. accuracy ${Math.round(accuracy)} m)` : '';
  return `Tisvike: ${prefix}${link ? `\nMy location: ${link}${approximation}` : '\nMy location is unavailable.'}\nPlease contact me directly.`;
}
