import { currentPosition, composeSafetyText, openSms } from './device';
import { nativeReady, sendDirectSms, placeDirectCall } from './directAndroid';

export async function runEmergency({ contacts, automaticCall = false, reason = 'SOS' }) {
  if (!contacts?.length) throw new Error('Save a trusted emergency contact first.');
  let location = null;
  // Do not hold up sending SMS for a GPS fix. A fast last-known location is preferred.
  try { location = await currentPosition({ quick: true }); } catch (_) { /* No GPS is acceptable */ }
  const body = composeSafetyText(`${reason}. I may need urgent help. Please call or locate me.`, location);
  const result = { nativeAvailable: nativeReady(), submitted: [], failed: [], call: 'not_requested', locationIncluded: !!location };
  // Each recipient is processed individually. This does not confirm carrier delivery.
  if (!result.nativeAvailable) throw new Error('Automatic SMS needs a Tisvike Android APK, not Expo Go.');
  for (const c of contacts) {
    try { await sendDirectSms(c.phone, body); result.submitted.push(c.name); }
    catch (e) { result.failed.push(`${c.name}: ${e.message}`); }
  }
  // Do not place an automatic call if no SMS request was accepted: leave the app in a failure state.
  if (automaticCall && contacts[0]) {
    try { await placeDirectCall(contacts[0].phone); result.call = 'initiated'; }
    catch (e) { result.call = `failed: ${e.message}`; }
  }
  return result;
}

export async function fallbackSms(contacts, reason = 'SOS') {
  const body = composeSafetyText(`${reason}. I may need urgent help. Please call me.`, null);
  return openSms(contacts.map(x => x.phone), body); // Manual SMS composer, always requires Send.
}
