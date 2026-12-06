import { currentPosition, locationLink, openSms } from './device';
import {fallbackSafetyMessage} from './safetyLocation';
// LOCKED_SAFETY_LOCATION_V1
import { nativeReady, sendDirectSms, placeDirectCall } from './directAndroid';

// Message requested by the user. GPS coordinates are included as text AND a map link.
export function pickupSosMessage(location, fallback = null) {
  const c = location?.coords;
  if (Number.isFinite(c?.latitude) && Number.isFinite(c?.longitude)) {
    const pair = `${c.latitude.toFixed(6)}, ${c.longitude.toFixed(6)}`;
    const stamp=Number.isFinite(location.timestamp)?location.timestamp:null;
    const age=stamp!==null?Math.max(0,Math.floor((Date.now()-stamp)/1000)):null;
    const freshness=age!==null&&age<=30?'Recent GPS fix':'Last known GPS fix';
    const time=stamp!==null?new Date(stamp).toISOString():'time unknown';
    const accuracy=Number.isFinite(c.accuracy)?Math.round(c.accuracy)+' m':'unknown';
    return `Please come pick me up. ${freshness}: ${pair}. ${locationLink(c)}. Recorded: ${time}; age: ${age===null?'unknown':age+'s'}; accuracy: ${accuracy}. - Tisvike SOS`;
  }
  if(fallback){const message=fallbackSafetyMessage(fallback);if(message)return message;}
  return "Please come pick me up, I'm at an unknown location (GPS unavailable). Please call me now. - Tisvike SOS";
}
export function driverPickupMessage(place, location) {
  const coords = location?.coords;
  if (!Number.isFinite(coords?.latitude) || !Number.isFinite(coords?.longitude))
    throw new Error('Your pickup GPS location is unavailable. Move somewhere safe with GPS access and try again.');
  const pickup = `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
  const pin = locationLink(coords);
  const dest = `https://www.google.com/maps/search/?api=1&query=${place.lat.toFixed(6)}%2C${place.lon.toFixed(6)}`;
  return `Please come pick me up. I'm at ${pickup}. ${pin}\nDestination: ${place.label} - ${dest}\nPlease confirm you can drive me safely. - Tisvike`;
}
/**
 * After missed check-in: SMS FIRST, then attempt a CALL. No claim of delivery/answer.
 * Direct Android may reject permission. The caller must inspect result failures.
 */
export async function runEmergency({ contacts, automaticSms = true, automaticCall = true, reason = 'SOS', dispatch = null, fallback = null }) {
  if (!contacts?.length) throw new Error('Save a consenting emergency contact first.');
  if (!automaticSms && !automaticCall) throw new Error('No emergency actions are enabled.');
  if (!nativeReady()) throw new Error('The native safety module is not linked into this Android APK.');
  let location = null;
  try { location = await currentPosition({ quick: true }); } catch (_) { }
  const body = pickupSosMessage(location, fallback);
  if(dispatch){
    const r=await dispatch(contacts.map(c=>c.phone),body,automaticSms,automaticCall);
    return {submitted:r.submitted.map(i=>contacts[i].name),failed:r.failed.map(i=>contacts[i].name+': '+(r.smsErrors?.[String(i)] || 'failed or outcome uncertain')),call:r.callIndex>=0?'attempted: '+contacts[r.callIndex].name:r.callFailed?(r.callError || 'failed or uncertain'):'not_requested',locationIncluded:!!location,incidentState:r.state,journalDegraded:r.journalDegraded,incidentId:r.id};
  }
  const result = { submitted: [], failed: [], call: 'not_requested', locationIncluded: !!location };
  if (automaticSms) {
    for (const c of contacts) {
      try { await sendDirectSms(c.phone, body); result.submitted.push(c.name); }
      catch (e) { result.failed.push(`${c.name}: ${e?.message || 'SMS failed'}`); }
    }
  }
  // Always attempt call after submitting SMS requests, including when SMS fails.
  if (automaticCall) {
    result.call = 'failed';
    for (const c of contacts) {
      try { await placeDirectCall(c.phone); result.call = `attempted: ${c.name}`; break; }
      catch (e) { result.call = `failed: ${e?.message || 'Android blocked the call'}`; }
    }
  }
  return result;
}
export async function fallbackSms(contacts, fallback = null) {
  let loc = null;
  try { loc = await currentPosition({ quick: true }); } catch (_) { }
  return openSms(contacts.map(x => x.phone), pickupSosMessage(loc, fallback));
}
