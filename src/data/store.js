import AsyncStorage from '@react-native-async-storage/async-storage';

// Keep the existing key so a patched APK retains saved trusted contacts and settings.
const KEY = '@tisvike/local-mvp-v2';
const baseSafety = {
  enabled: false, testMotion: false, shake: true, fall: true,
  shakeSensitivity: 'gentle', automaticSms: true, automaticCall: false,
  lockMonitoring: false, consentedV32: false,
};
export const EMPTY_DATA = {
  contacts: [], places: [], homeAddress: '', emergencyNumber: '',
  accent: 'blue', contrast: false, trip: null, checkIns: [],
  safety: baseSafety, safetyEvents: [],
  timer: { duration: 1800, remaining: 1800, endAt: 0 },
};

export const normalizePhone = raw => {
  const v = String(raw || '').replace(/[\s()-]/g, '');
  return /^\+?[0-9]{7,15}$/.test(v) ? v : null;
};
export const normalizeDialNumber = raw => {
  const v = String(raw || '').replace(/[\s()-]/g, '');
  return /^\+?[0-9]{2,15}$/.test(v) ? v : null;
};
export const validAddress = text => typeof text === 'string' && text.trim().length >= 3 && text.trim().length <= 180;
export const validCoords = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
export const placeLabel = label => typeof label === 'string' ? label.trim().slice(0, 30) : '';
export const cleanPlace = place => {
  if (!place || typeof place !== 'object') return null;
  const lat = typeof place.lat === 'number' ? place.lat : NaN;
  const lon = typeof place.lon === 'number' ? place.lon : NaN;
  const label = placeLabel(place.label);
  if (label.length < 2 || !validCoords(lat, lon)) return null;
  return { id: String(place.id || `${Date.now()}`), label, lat, lon };
};

export function cleanData(input) {
  const data = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const safety = data.safety || {};
  const places = Array.isArray(data.places) ? data.places.map(cleanPlace).filter(Boolean).slice(0, 8) : [];
  const trip = data.trip;
  const rawTimer = data.timer || {};
  const duration = Number.isInteger(rawTimer.duration) && rawTimer.duration >= 60 && rawTimer.duration <= 14400 ? rawTimer.duration : 1800;
  const remaining = Number.isInteger(rawTimer.remaining) ? Math.max(0, Math.min(duration, rawTimer.remaining)) : duration;
  const endAt = Number.isFinite(rawTimer.endAt) && rawTimer.endAt > 0 ? rawTimer.endAt : 0;
  return {
    contacts: Array.isArray(data.contacts) ? data.contacts.filter(c => c && typeof c.name === 'string' && normalizePhone(c.phone) && ['contact', 'driver'].includes(c.kind))
      .slice(0, 12).map(c => ({ id: String(c.id), name: c.name.trim().slice(0, 60), phone: normalizePhone(c.phone), kind: c.kind })) : [],
    places,
    timer: { duration, remaining, endAt },
    homeAddress: validAddress(data.homeAddress) ? data.homeAddress.trim() : '',
    emergencyNumber: normalizeDialNumber(data.emergencyNumber) || '',
    accent: data.accent === 'orange' ? 'orange' : 'blue', contrast: data.contrast === true,
    trip: trip && typeof trip.destination === 'string' && typeof trip.startedAt === 'string' ? {
      destination: trip.destination.slice(0, 180),
      destLat: validCoords(trip.destLat, trip.destLon) ? trip.destLat : null,
      destLon: validCoords(trip.destLat, trip.destLon) ? trip.destLon : null,
      startedAt: trip.startedAt, mode: trip.mode === 'trusted' ? 'trusted' : 'other',
      driverName: String(trip.driverName || '').slice(0, 60),
    } : null,
    safety: {
      enabled: safety.enabled === true && safety.consentedV32 === true,
      consentedV32: safety.consentedV32 === true,
      testMotion: safety.testMotion === true,
      shake: safety.shake !== false, fall: safety.fall !== false,
      shakeSensitivity: safety.shakeSensitivity === 'standard' ? 'standard' : 'gentle',
      automaticSms: safety.automaticSms !== false, automaticCall: safety.automaticCall === true,
      // Never silently enable a foreground service from migrated settings.
      // Explicit opt-in occurs through the native "Start lock-screen monitor" action.
      lockMonitoring: safety.lockMonitoring === true,
    },
    safetyEvents: Array.isArray(data.safetyEvents) ? data.safetyEvents.filter(e => e && typeof e.at === 'string').slice(0, 15)
      .map(e => ({ at: e.at, reason: String(e.reason || '').slice(0, 32), result: String(e.result || '').slice(0, 250) })) : [],
    checkIns: Array.isArray(data.checkIns) ? data.checkIns.filter(e => e && typeof e.at === 'string' && typeof e.destination === 'string').slice(0, 20)
      .map(e => ({ at: e.at, destination: e.destination.slice(0, 180) })) : [],
  };
}
export async function loadData() {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? cleanData(JSON.parse(raw)) : cleanData(EMPTY_DATA);
}
export async function saveData(data) { await AsyncStorage.setItem(KEY, JSON.stringify(cleanData(data))); }
