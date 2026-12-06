import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Location from 'expo-location';
import { normalizePhone } from '../data/store';
import {validSafetyFallback} from './safetyLocation';
// LOCKED_SAFETY_LOCATION_V1

const native = Platform.OS === 'android' ? requireOptionalNativeModule('TisvikeSafety') : null;
export const nativeReady = () => !!native;
export function nativeDiagnostic() {
  if (Platform.OS !== 'android') return 'Automatic native actions are Android-only.';
  return native ? 'TisvikeSafety linked. Permission and lock-screen behavior still require device testing.'
    : 'TisvikeSafety NOT LINKED. A newly built standalone Android APK is required.';
}
export async function requestSafetyPermissions({sms=true,calls=false}={}) {
  if (!nativeReady()) return {granted:false,smsGranted:false,callGranted:false,reason:'Native module missing'};
  const smsResult = sms ? await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.SEND_SMS, {
    title:'Allow automatic SOS texts?',message:'Tisvike can send real paid SMS to saved contacts after your approved emergency action. False alarms are possible.',buttonPositive:'Allow',buttonNegative:'Deny',
  }) : null;
  const callResult = calls ? await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CALL_PHONE, {
    title:'Allow calling saved contacts?',message:'After an unanswered check, Tisvike can attempt a phone call. Android may block a background call.',buttonPositive:'Allow',buttonNegative:'Deny',
  }) : null;
  const smsGranted = smsResult === PermissionsAndroid.RESULTS.GRANTED;
  const callGranted = callResult === PermissionsAndroid.RESULTS.GRANTED;
  const granted = (!sms||smsGranted)&&(!calls||callGranted);
  return {granted,smsGranted,callGranted,reason:granted?'Granted':'Android denied or restricted one or more requested permissions.'};
}
export async function sendDirectSms(phone,message) {
  const to=normalizePhone(phone);
  if (!to) throw new Error('Valid trusted contact number required.');
  if (!nativeReady()) throw new Error('Native module missing.');
  if (!(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.SEND_SMS))) throw new Error('Direct SMS permission denied.');
  return native.sendDirectSms(to,message);
}
export async function placeDirectCall(phone) {
  const to=normalizePhone(phone);
  if (!to) throw new Error('Valid trusted contact number required.');
  if (!nativeReady()) throw new Error('Native module missing.');
  if (!(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CALL_PHONE))) throw new Error('Direct-call permission denied.');
  return native.callDirect(to);
}
export async function speakStayPut() {
  if (!nativeReady()) return false;
  try { await native.speakStayPut(); return true; } catch (_) { return false; }
}
export const nativeSafetyLocationAvailable = () => typeof native?.startLockMonitoringWithFallback === 'function';
export async function startLockMonitoring(contacts, {shake=true,fall=true,shakeSensitivity='gentle',automaticSms=true,automaticCall=false,voiceCheck=false}={}, testOnly=false, fallback=null) {
  if (!nativeReady() || typeof native.smsReceiptSnapshot!=='function') throw new Error('Install the new Safety Engine development APK first.');
  if (shake && !volumeGateAvailable()) throw new Error('Rebuild the Android APK before enabling shake monitoring.');
  const phoneNumbers=contacts.map(c=>normalizePhone(c.phone)).filter(Boolean);
  if (!testOnly && !phoneNumbers.length) throw new Error('Save one consenting emergency contact first.');
  if (!testOnly) {
    if(!automaticSms&&!automaticCall) throw new Error('Choose at least one emergency action.');
    const perms=await requestSafetyPermissions({sms:automaticSms,calls:automaticCall});
    if (!perms.granted) throw new Error('Allow the selected emergency actions in Android Settings.');
  }
  let loc=await Location.getForegroundPermissionsAsync();
  if(loc.status!=='granted'&&loc.canAskAgain!==false) loc=await Location.requestForegroundPermissionsAsync();
  if (loc.status!=='granted') throw new Error('Location permission is required for lock-screen monitoring.');
  if (Platform.Version>=33) {
    const notify=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS, {
      title:'Show safety checks on your lock screen?',message:'Allow Tisvike to show a persistent monitor notification and an I AM OK cancellation action.',buttonPositive:'Allow',buttonNegative:'Deny'
    });
    if (notify!==PermissionsAndroid.RESULTS.GRANTED) throw new Error('Allow notifications so you can cancel the alert while the screen is locked.');
  }
  // SAFETY_VOICE_CHECK_V1
  // SAFETY_VOICE_RECOVERY_V1: optional voice capability must not silently change the approved mode.
  let voiceFallback = false;
  async function approveButtonOnly(reason) {
    const accepted = await new Promise(resolve => Alert.alert(
      'Voice safety check unavailable',
      reason + '\n\n' + (testOnly ? 'Continue a button-only test? No SMS or calls will be made.' : 'Continue with automatic SOS using the I AM OK button only? Voice responses will NOT cancel alerts. Your selected SMS/call actions still apply.'),
      [{text:'Cancel',style:'cancel',onPress:()=>resolve(false)}, {text:'Continue without voice',onPress:()=>resolve(true)}],
      {cancelable:true,onDismiss:()=>resolve(false)}
    ));
    if (!accepted) throw Error('Monitoring was not started. Voice cancellation is unavailable.');
    voiceFallback = true;
  }
  if(voiceCheck){
    if(typeof native.startLockMonitoringVoice!=='function')throw Error('Install the voice safety check APK first.');
    const mic=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if(mic!==PermissionsAndroid.RESULTS.GRANTED)await approveButtonOnly('Microphone access was not granted.');
  }
  const args=[phoneNumbers,!testOnly&&automaticSms,!testOnly&&automaticCall,shake,fall,shakeSensitivity,testOnly];
  const selected=!testOnly&&fallback?validSafetyFallback(fallback):null;
  if(voiceCheck && !voiceFallback){
    try { return await native.startLockMonitoringVoice(...args,selected?JSON.stringify(selected):''); }
    catch (e) {
      // This exact native preflight rejection happens BEFORE the monitor is armed.
      // Never retry an arbitrary native failure or an uncertain service start.
      if(!String(e?.message || e).includes('Offline speech recognition unavailable; turn off voice safety check to use button-only monitoring')) throw e;
      await approveButtonOnly('Android does not report a compatible on-device speech recognizer. No voice responses can be transcribed on this monitor.');
    }
  }
  if(selected){
    if(!nativeSafetyLocationAvailable())throw Error('This APK cannot use a locked safety location in automatic SOS. Install the new APK or unlock the location before starting monitoring. Manual SOS still supports it.');
    const result = await native.startLockMonitoringWithFallback(...args.slice(0,6),JSON.stringify(selected));
    return voiceFallback ? "monitor_requested_voice_fallback" : result;
  }
  const result = await native.startLockMonitoring(...args);
  return voiceFallback ? "monitor_requested_voice_fallback" : result;
}
export async function stopLockMonitoring() {
  if (!nativeReady()) throw new Error('Native module missing.');
  return native.stopLockMonitoring();
}
export async function getLockMonitorStatus() {
  if (!nativeReady() || !native.getLockMonitorStatus) return {active:false,lastEvent:'Native module missing'};
  return native.getLockMonitorStatus();
}
export async function updateLockContacts(contacts) {
  if (!nativeReady() || !native.updateLockContacts) return 0;
  return native.updateLockContacts(contacts.map(c=>normalizePhone(c.phone)).filter(Boolean));
}
export async function openManualDialer(phone) {
  const to=normalizePhone(phone);
  if (to) await Linking.openURL(`tel:${to}`);
}

// Native-only hardware gesture. Fail closed on older development clients.
export const volumeGateAvailable = () => !!native && typeof native.configureShakeGate==='function' && typeof native.shakeArmToken==='function' && typeof native.consumeShakeArm==='function' && typeof native.shakeArmSeconds==='function' && typeof native.clearShakeArm==='function';
export function configureShakeGate(mode){try { if(volumeGateAvailable()) native.configureShakeGate(mode); } catch (_) {} }
export function shakeArmToken(){try{return volumeGateAvailable()?native.shakeArmToken():0;}catch(_){return 0;}}
export function consumeShakeArm(token){try{return volumeGateAvailable()&&native.consumeShakeArm(token)===true;}catch(_){return false;}}
export function shakeArmSeconds(){try{return volumeGateAvailable()?native.shakeArmSeconds():0;}catch(_){return 0;}}
export function clearShakeArm(){try{if(volumeGateAvailable()) native.clearShakeArm();}catch(_) {}}

export async function smsReceiptSnapshot(){if(!native?.smsReceiptSnapshot)return null;return JSON.parse(await native.smsReceiptSnapshot());}
export async function setSmsVoiceFeedback(value){if(!native?.setSmsVoiceFeedback)throw Error('New APK required');return native.setSmsVoiceFeedback(value);}
export async function getSmsVoiceFeedback(){return native?.getSmsVoiceFeedback?await native.getSmsVoiceFeedback():false;}

// Native incident bridge. An outdated APK must not silently bypass journaling.
export async function dispatchEmergency(numbers,text,sms,calls){
  if(typeof native?.dispatchEmergency!=='function')throw Error('Install the Batch 1B Android APK before using automatic SOS. Manual dialer and SMS composer remain available.');
  const valid=numbers.map(normalizePhone);if(valid.some(x=>!x)||new Set(valid).size!==valid.length)throw Error('Check saved emergency contact numbers.');
  return native.dispatchEmergency(valid,text,sms,calls);
}
export async function netCoreSnapshot(){if(typeof native?.netCoreSnapshot!=='function')throw Error('Batch 1B APK required.');return JSON.parse(await native.netCoreSnapshot());}
export async function netCoreNetwork(){if(typeof native?.netCoreNetwork!=='function')throw Error('Batch 1B APK required.');return native.netCoreNetwork();}
