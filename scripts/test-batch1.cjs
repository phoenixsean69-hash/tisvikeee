'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const raw=read('src/services/autoSafety.js').replace(/^import .*?;\s*$/gm,'').replace(/\bexport\s+/g,'');
const {pickupSosMessage,runEmergency}=vm.runInNewContext(raw+'\n({pickupSosMessage,runEmergency})',{
 locationLink:()=> 'https://maps.example/pin',currentPosition:async()=>null,nativeReady:()=>true,sendDirectSms:async()=>{throw Error('No credit');},placeDirectCall:async()=>{},openSms:async()=>{},
});
const coords={latitude:-17.8,longitude:31.04,accuracy:22};
assert.match(pickupSosMessage({coords,timestamp:Date.now()-10000}),/Recent GPS fix.*age: \d+s; accuracy: 22 m/);
assert.match(pickupSosMessage({coords,timestamp:Date.now()-600000}),/Last known GPS fix/);
assert.match(pickupSosMessage({coords}),/time unknown/);
assert.match(pickupSosMessage(null),/GPS unavailable/);
const native='modules/tisvike-safety/android/src/main/java/expo/modules/tisvikesafety/';
const service=read(native+'SafetyMonitorService.kt'), app=read('App.js'), sms=read(native+'SafetyActions.kt'), mod=read(native+'TisvikeSafetyModule.kt');
assert.match(app,/return toggleLockMonitor\('real'\)/);assert.match(app,/const emergencyRunning = useRef\(false\)/);assert.doesNotMatch(app,/alarmLocked\.current \|\| running\.current/);
assert.match(service,/cancellationAvailable\(\)/);assert.match(service,/Last known GPS fix/);assert.match(service,/if \(!prefs.getBoolean\("armed",false\) \|\| !cancellationAvailable\(\)\)/);
assert.match(sms,/sendMultipartTextMessage\(to, null, segments, sent, delivered\)/);assert.match(mod,/Stop native monitoring before editing contacts/);
assert.match(read('modules/tisvike-safety/android/src/main/AndroidManifest.xml'),/SmsReceiptReceiver" android:exported="false"/);
(async()=>{const result=await runEmergency({contacts:[{name:'Test',phone:'+263771234567'}],automaticSms:true,automaticCall:true});assert.equal(result.failed.length,1);assert.equal(result.call,'attempted: Test');console.log('PASS: GPS age/accuracy, SMS failure does not suppress call, native monitoring and receipt wiring (source checks only)');})().catch(e=>{console.error(e);process.exitCode=1;});
