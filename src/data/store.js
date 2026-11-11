import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@tisvike/local-mvp-v2';

export const EMPTY_DATA = {
  contacts: [],
  homeAddress: '',
  emergencyNumber: '',
  accent: 'blue',
  contrast: false,
  trip: null,
  checkIns: [],
  safety: { enabled: false, shake: true, fall: true, automaticCall: false },
  safetyEvents: [],
};

export function normalizePhone(raw) {
  const value = String(raw || '').replace(/[\s()-]/g, '');
  return /^\+?[0-9]{7,15}$/.test(value) ? value : null;
}

export function normalizeDialNumber(raw) {
  const value = String(raw || '').replace(/[\s()-]/g, '');
  return /^\+?[0-9]{2,15}$/.test(value) ? value : null;
}

export function validAddress(input) {
  return typeof input === 'string' && input.trim().length >= 3 && input.trim().length <= 180;
}

export function cleanData(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ...EMPTY_DATA };
  return {
    contacts: Array.isArray(input.contacts) ? input.contacts.filter(x =>
      x && typeof x.name === 'string' && normalizePhone(x.phone) &&
      ['contact', 'driver'].includes(x.kind)).slice(0, 12).map(x => ({
        id: String(x.id), name: x.name.slice(0, 60), phone: normalizePhone(x.phone), kind: x.kind,
      })) : [],
    homeAddress: validAddress(input.homeAddress) ? input.homeAddress.trim() : '',
    emergencyNumber: normalizeDialNumber(input.emergencyNumber) || '',
    accent: input.accent === 'orange' ? 'orange' : 'blue',
    contrast: input.contrast === true,
    trip: input.trip && typeof input.trip.destination === 'string' &&
      typeof input.trip.startedAt === 'string' ? {
        destination: input.trip.destination.slice(0, 180),
        startedAt: input.trip.startedAt,
        mode: input.trip.mode === 'trusted' ? 'trusted' : 'other',
        driverName: String(input.trip.driverName || '').slice(0, 60),
      } : null,
    safety: {
      enabled: input.safety?.enabled === true,
      shake: input.safety?.shake !== false,
      fall: input.safety?.fall !== false,
      automaticCall: input.safety?.automaticCall === true,
    },
    safetyEvents: Array.isArray(input.safetyEvents) ? input.safetyEvents.filter(x => x && typeof x.at === 'string' && typeof x.reason === 'string').slice(0, 15).map(x => ({
      at: x.at, reason: x.reason.slice(0, 32), result: String(x.result || '').slice(0, 180)
    })) : [],
    checkIns: Array.isArray(input.checkIns) ? input.checkIns.filter(x =>
      x && typeof x.at === 'string' && typeof x.destination === 'string').slice(0, 20).map(x => ({
        at: x.at, destination: x.destination.slice(0, 180),
      })) : [],
  };
}

export async function loadData() {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return { ...EMPTY_DATA };
  return cleanData(JSON.parse(raw));
}

export async function saveData(data) {
  await AsyncStorage.setItem(KEY, JSON.stringify(cleanData(data)));
}
