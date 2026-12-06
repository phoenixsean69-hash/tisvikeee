import { Linking, Share } from 'react-native';
import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { normalizePhone, normalizeDialNumber } from '../data/store';

export function locationLink(coords) {
  if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) return '';
  return `https://www.google.com/maps/search/?api=1&query=${coords.latitude.toFixed(6)}%2C${coords.longitude.toFixed(6)}`;
}

// LOCKED_SAFETY_LOCATION_V1: bounded fresh fix; SOS still proceeds if location is unavailable.
export async function currentPosition({ quick = false } = {}) {
  let permission=await Location.getForegroundPermissionsAsync();
  if (!quick && permission.status!=='granted' && permission.canAskAgain!==false) permission=await Location.requestForegroundPermissionsAsync();
  if (permission.status!=='granted') {
    if(quick)return null;
    throw new Error('Location permission was not granted. You can still make calls or send a message without GPS.');
  }
  if(!quick){
    const last=await Location.getLastKnownPositionAsync({maxAge:60000,requiredAccuracy:1200});
    if(last?.coords)return last;
    return await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
  }
  const usable=p=>p&&Number.isFinite(p.coords?.latitude)&&Number.isFinite(p.coords?.longitude)&&Math.abs(p.coords.latitude)<=90&&Math.abs(p.coords.longitude)<=180&&Number.isFinite(p.timestamp)&&Date.now()-p.timestamp>=0&&Date.now()-p.timestamp<=60000;
  let timer;
  try{
    const fresh=await Promise.race([Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced}).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000);})]);
    if(usable(fresh))return fresh;
  }catch(_){}finally{clearTimeout(timer);}
  try{const last=await Location.getLastKnownPositionAsync({maxAge:60000,requiredAccuracy:1200});return usable(last)?last:null;}catch(_){return null;}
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
