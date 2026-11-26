// Tests automatic CALL_PHONE escalation even when direct SMS is unavailable.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
let source = fs.readFileSync(path.join(__dirname, '..', 'src/services/autoSafety.js'), 'utf8');
source = source.replace(/^import .*?;\s*$/gm, '').replace(/\bexport\s+/g, '');
const events = [];
const context = {
  currentPosition: async () => null,
  locationLink: () => 'https://maps.google.com/?q=0,0',
  openSms: () => {},
  nativeReady: () => true,
  sendDirectSms: async (phone) => { events.push('SMS:' + phone); if (phone === '+263772222222') throw new Error('SMS denied'); },
  placeDirectCall: async (phone) => { events.push('CALL:' + phone); if (phone === '+263771111111') throw new Error('Call blocked'); },
};
const { runEmergency } = vm.runInNewContext(source + '\n({ runEmergency })', context);
const contacts = [
  { name: 'First', phone: '+263771111111' },
  { name: 'Second', phone: '+263772222222' },
];
(async () => {
  let result = await runEmergency({ contacts, automaticSms: false, automaticCall: true });
  assert.equal(result.submitted.length, 0);
  assert.equal(result.call, 'attempted: Second');
  assert.deepEqual(events, ['CALL:+263771111111','CALL:+263772222222']);
  events.length = 0;
  result = await runEmergency({ contacts, automaticSms: true, automaticCall: true });
  assert.equal(result.submitted.length, 1);
  assert.equal(result.failed.length, 1);
  assert.equal(result.call, 'attempted: Second', 'Call still attempted even when an SMS fails');
  assert.deepEqual(events, ['SMS:+263771111111','SMS:+263772222222','CALL:+263771111111','CALL:+263772222222']);
  await assert.rejects(runEmergency({ contacts, automaticSms: false, automaticCall: false }));
  console.log('PASS: call-only mode, SMS failure independence, call fallback, no-action guard');
})().catch(error=>{ console.error(error); process.exit(1); });
