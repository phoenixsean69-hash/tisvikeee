const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const file = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const strip = s => s.replace(/^import .*?;\s*$/gms, '').replace(/\bexport\s+/g, '');
const get = (rel, globals, names) => vm.runInNewContext(strip(file(rel))+`\n({${names.join(',')}})`, globals);
const store = get('src/data/store.js', {AsyncStorage:{}},['cleanData','cleanPlace','normalizePhone']);
const c = store.cleanData({places:[{id:1,label:'Home',lat:-17.8,lon:31.04},
  {id:2,label:'Bad',lat:Infinity,lon:31}, {id:3,label:'Out of range',lat:97,lon:31}]});
assert.equal(c.places.length,1);
assert.equal(c.places[0].label,'Home');
assert.equal(store.cleanPlace({label:'Office',lat:0,lon:0})?.label,'Office');
assert.equal(store.cleanPlace({label:'Office',lat:'',lon:''}),null);
assert.equal(store.cleanData({safety:{lockMonitoring:true}}).safety.enabled,false);
const safety = get('src/services/autoSafety.js',{
  currentPosition:async()=>({coords:{latitude:-17.826,longitude:31.033}}),
  locationLink:()=> 'https://maps.test/pin',openSms:()=>true,
  nativeReady:()=>true,
  sendDirectSms:async(n,m)=>{ trace.push('SMS:'+n); assert(m.startsWith('Please come pick me up')); },
  placeDirectCall:async n=>{trace.push('CALL:'+n);},
},['runEmergency','driverPickupMessage','pickupSosMessage']);
let trace=[];
assert(safety.pickupSosMessage({coords:{latitude:-17.83,longitude:31.04}}).includes('-17.830000, 31.040000'));
assert(safety.pickupSosMessage(null).includes('GPS unavailable'));
assert(safety.driverPickupMessage({label:'Home',lat:-17.8,lon:31.03}, {coords:{latitude:-17.9,longitude:31.1}}).includes('Destination: Home'));
(async()=>{
 const result=await safety.runEmergency({contacts:[{name:'A',phone:'+263771234567'}],automaticSms:true,automaticCall:true});
 assert.deepEqual(trace,['SMS:+263771234567','CALL:+263771234567']);
 assert.equal(result.submitted.length,1);
 const service=file('modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/SafetyMonitorService.kt');
 const engine=file('modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/IncidentCore.kt');
  assert(service.includes('NetCoreJournal.dispatch(this,event,numbers,where,sms,calls)'));
  assert(engine.indexOf('if (sms) for')>=0 && engine.indexOf('if (sms) for') < engine.indexOf('if (calls) for'), 'Native dispatcher must submit SMS before call');
 assert(service.includes('ACTION_CANCEL'));
 assert(service.includes('setVisibility(Notification.VISIBILITY_PUBLIC)'));
 assert(service.includes('PARTIAL_WAKE_LOCK'));
 assert(service.includes('if (prefs.getBoolean("testOnly", false)) {'), 'Native dry-run must short-circuit before emergency delivery');
 assert(file('src/screens/Ride.js').includes('Where do you wanna go?'));
 assert(file('src/screens/Profile.js').includes('Pin a destination on map'));
 assert(file('src/screens/PlacePicker.js').includes('onMessage'));
 console.log('PASS: saved pinned places, exact SOS message, pickup text, SMS-before-call, native lock-screen notification and cancellation source checks');
})().catch(e=>{console.error(e);process.exit(1)});
