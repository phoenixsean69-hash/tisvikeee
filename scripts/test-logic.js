/* No dependencies needed: exercise pure helper functions from source using Node's VM. */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
function getPure(sourceFile, imports, output) {
  let source = fs.readFileSync(path.join(root, sourceFile), 'utf8');
  source = source.replace(/^import .*?;\s*$/gm, '').replace(/\bexport\s+/g, '');
  return vm.runInNewContext(source + '\n({ ' + output.join(', ') + ' })', imports);
}
const store = getPure('src/data/store.js', { AsyncStorage: {} },
  ['normalizePhone','normalizeDialNumber','validAddress','cleanData','EMPTY_DATA']);
assert.equal(store.normalizePhone('+263 77 123 4567'), '+263771234567');
assert.equal(store.normalizePhone('123'), null);
assert.equal(store.normalizePhone('unsafe;+263'), null);
assert.equal(store.normalizeDialNumber('112'), '112');
assert.equal(store.normalizeDialNumber(''), null);
assert.equal(store.validAddress('Bindura'), true);
assert.equal(store.validAddress(''), false);
const clean = store.cleanData({ contacts: [
  { id: 1, name: 'Person', phone: '+263 77 1234567', kind: 'contact' },
  { id: 2, name: 'Invalid', phone: 'ABC', kind: 'driver' },
], emergencyNumber: '112', homeAddress: 'Bindura', trip: { destination: 'Home', startedAt: '2026-11-11T08:00:00Z', mode: 'trusted' } });
assert.equal(clean.contacts.length, 1);
assert.equal(clean.contacts[0].phone, '+263771234567');
assert.equal(clean.emergencyNumber, '112');
assert.equal(clean.trip.destination, 'Home');
assert.equal(clean.contacts[0].kind, 'contact');
assert.equal(clean.safety.shakeSensitivity, 'gentle');
assert.equal(clean.safety.automaticSms, true);
assert.equal(clean.safety.enabled, false, 'Old monitoring must be disabled after safety update');
const old = store.cleanData({ safety: { enabled: true, automaticCall: true } });
assert.equal(old.safety.enabled, false, 'No silent carryover of previous auto dispatch consent');
const fresh = store.cleanData({ safety: { enabled: true, consentedV32: true } });
assert.equal(fresh.safety.enabled, true);
const prefs = store.cleanData({ safety: { shakeSensitivity: 'standard', automaticSms: false, automaticCall: true } });
assert.equal(prefs.safety.shakeSensitivity, 'standard');
assert.equal(prefs.safety.automaticSms, false);
assert.equal(prefs.safety.automaticCall, true);


const device = getPure('src/services/device.js', {
  Location: {}, SMS: {}, Linking: {}, Share: {},
  normalizePhone: store.normalizePhone, normalizeDialNumber: store.normalizeDialNumber,
}, ['locationLink', 'composeSafetyText']);
const link = device.locationLink({ latitude: -17.33, longitude: 31.04 });
assert(link.includes('-17.330000%2C31.040000'));
assert.equal(device.locationLink(null), '');
assert(device.composeSafetyText('I need help', null).includes('location is unavailable'));
assert(device.composeSafetyText('I need help', { coords: { latitude: -17.33, longitude: 31.04, accuracy: 20 } }).includes('accuracy 20 m'));
console.log('PASS: phone validation, emergency number validation, local state sanitization, location URL and SOS text');
