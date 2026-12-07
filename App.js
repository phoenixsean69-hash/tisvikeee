import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, ScrollView, StatusBar, Platform, KeyboardAvoidingView,
  StyleSheet, BackHandler, Alert, ActivityIndicator, AppState, Vibration, Modal, Linking,
} from 'react-native';
import { getTheme } from './src/theme';
import { Brand, BottomNav, Label, Action } from './src/components/UI';
import { EMPTY_DATA, loadData, saveData } from './src/data/store';
import {
  currentPosition, openPhone, openSms, shareText, openDirections,
  findNearbyTransport, composeSafetyText,
} from './src/services/device';
import Home from './src/screens/Home';
import InzwiSetup from './src/features/user/InzwiSetup'; // INZWI_V2_OPTIONAL_SETUP
import Ride from './src/screens/Ride';
import {useScheduledRides} from './src/features/ride/useScheduledRides';
import {ScheduledRidesPanel,ScheduledRidePrompt} from './src/screens/ScheduledRides';
import {useDriverPickup,DriverPickupPanel,DriverPickupModal,pickupRequestId} from './src/screens/DriverPickup'; // TISVIKE_SMS_FIRST_V1
import {createPickupSms} from './src/services/pickup-sms';
import {getAvailabilityService} from './src/config/appwrite';
import {PlatformAlert} from './src/services/platform-alert';
import {usePassengerRide,useTrustedRideNotice} from './src/features/ways/useRideEvents';
import * as RideLocation from 'expo-location';
// Earlier marketplace modules are retained on disk but no longer used by passenger mode.
import JourneySharing from './src/screens/JourneySharing';
import SOS from './src/screens/SOS';
import Profile from './src/screens/Profile';
import Feature from './src/screens/Feature';
import Tools from './src/screens/Tools';
import RegisterVehicle from './src/features/driver/RegisterVehicle';
import {resolveRoute,visibleWorkspaceTab} from './src/navigation/workspaces';
import AuthScreen from './src/screens/AuthScreen';
import useMobileAccount from './src/features/auth/useMobileAccount';
import {bindScheduledInbox} from './src/services/scheduled-inbox';
import InzwiPanel, {stopInzwi} from './src/features/user/InzwiPanel'; // INZWI_V1_NATIVE_TEST
import AccountPanel from './src/screens/AccountPanel';
import {Journeys} from './src/screens/Workspace';
import RolePanel from './src/screens/RolePanel';
import TrustedWorkspace from './src/screens/TrustedWorkspace';
import useWaysDriver from './src/features/ways/useWaysDriver';
// TISVIKE_PROFILE_TRUSTED_CONTACTS_V1
import TrustedPeople from './src/screens/TrustedPeople';
import useMobileRole from './src/features/auth/useMobileRole';
import {accountRoute} from './src/features/auth/profile-core';
import {DriverDashboard, DriverRideFlow, DriverTripHistory, DriverEarnings, DriverProfile} from './src/features/driver/DriverScreens';
import DriverActivity from './src/features/driver/DriverActivity';
import MyVehicle from './src/features/driver/MyVehicle';
import useDriverData from './src/features/driver/useDriverData';
// M12_DRIVER_WORKSPACE
// M11B_ACTIVITY: development workspace only.
import {DriverHeader,DriverBottomNav,DriverFontGate} from './src/features/driver/DriverUI';
import {INITIAL_DRIVER_DEMO, reduceDriverDemo} from './src/features/driver/demo-state';
import { configureShakeGate, shakeArmToken, consumeShakeArm, shakeArmSeconds, volumeGateAvailable, clearShakeArm } from './src/services/directAndroid';
import { Accelerometer } from 'expo-sensors';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { createMotionDetector } from './src/services/motionDetector';
import { nativeReady, nativeDiagnostic, requestSafetyPermissions, sendDirectSms,
  speakStayPut, startLockMonitoring, stopLockMonitoring, getLockMonitorStatus, updateLockContacts } from './src/services/directAndroid';
import { dispatchEmergency } from './src/services/directAndroid';
import { runEmergency, fallbackSms, driverPickupMessage } from './src/services/autoSafety';
import {activeSafetyVenue,cleanSafetyVenue,newSafetyLock} from './src/services/safetyLocation';
import {nativeSafetyLocationAvailable} from './src/services/directAndroid';
import SafetyLocationPanel from './src/screens/SafetyLocationPanel';
// LOCKED_SAFETY_LOCATION_V1

export default function App() {
  const [model, setModel] = useState(EMPTY_DATA);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState('home');
  const mobileAccount = useMobileAccount();
  const mobileRole = useMobileRole(mobileAccount);
  const mode = accountRoute(mobileAccount, mobileRole);
  // TISVIKE_P05C_ACCOUNT_BOUND_SMS
  useEffect(()=>{
    if(mode==='driver'||mode==='user'||mode==='trusted_user'||mobileAccount.status==='signedOut'){
      try{bindScheduledInbox(mobileAccount.status==='signedOut'?'':mobileAccount.user?.id,mode);}catch(_){}
    }
  },[mode,mobileAccount.user?.id,mobileAccount.status]);
  const safetyLocationOwner=mode==='user'?mobileAccount.user?.id||null:null;
  const rideOwner=useRef(safetyLocationOwner);rideOwner.current=safetyLocationOwner;
  const previousSafetyOwner=useRef(null);
  useEffect(()=>{
    const previous=previousSafetyOwner.current;
    previousSafetyOwner.current=safetyLocationOwner;
    if(previous&&previous!==safetyLocationOwner&&nativeReady()&&currentModel.current.safetyVenueLock?.owner===previous)stopLockMonitoring().then(()=>refreshLockStatus()).catch(e=>notice('Safety monitor stop failed',e.message));
  },[safetyLocationOwner]);
  const inzwiOwner = mode==='user' ? mobileAccount.user?.id : null;
  useEffect(()=>{stopInzwi();},[inzwiOwner]);
  const testActivity = false; // Do not show seeded activity as live trip data.
  const activitySnapshot=useDriverData('activity',mobileAccount,testActivity);
  const vehicleSnapshot=useDriverData('vehicle',mobileAccount,mode==='driver');
  const [guestAccess,setGuestAccess] = useState(false);
  const [driverDemo, setDriverDemo] = useState(INITIAL_DRIVER_DEMO);
  function driverEvent(event) { if (__DEV__ && mode==='driver') setDriverDemo(previous=>reduceDriverDemo(previous,event)); }
  const [feature, setFeature] = useState(null);
  useEffect(()=>{let live=true;const openSafe=url=>{if(live&&typeof url==='string'&&/^tisvike:\/\/safe-now\/?$/.test(url)){setGuestAccess(true);setFeature(null);setTab('sos');}};const sub=Linking.addEventListener('url',e=>openSafe(e.url));Linking.getInitialURL().then(openSafe).catch(()=>{});return()=>{live=false;sub.remove();};},[]);
  const [rideType, setRideType] = useState('trusted');
  const [position, setPosition] = useState(null); // Only retained in RAM, never persisted.
  const [busy, setBusy] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [motionAvailable, setMotionAvailable] = useState(null);
  const [lockStatus, setLockStatus] = useState({active:false,lastEvent:''});
  const [shakeSeconds,setShakeSeconds]=useState(0);
  const timerNotified=useRef(0);
  const [motionStats, setMotionStats] = useState({ samples: 0, g: '--' });
  const lastStatsAt = useRef(0);
  const [alarm, setAlarm] = useState(null);
  const safetyAudio = useAudioPlayer(require('./assets/safety-confirm.mp3'));
  const alarmLocked = useRef(false);
  const detectRef = useRef(null);
  const running = useRef(false);
  const emergencyRunning = useRef(false);
  const contactEditing = useRef(false);
  const currentModel = useRef(model); currentModel.current = model;
  const scroll = useRef(null);
  const c = useMemo(() => getTheme(model.accent, model.contrast), [model.accent, model.contrast]);
  const emergencyContacts = model.contacts.filter(x => x.kind === 'contact');
  const activeRef = useRef(appActive);
  activeRef.current = appActive;
  const trustedDrivers = model.contacts.filter(x => x.kind === 'driver');
  async function refreshLockStatus() {
    const status = await getLockMonitorStatus().catch(e=>({active:false,lastEvent:e.message}));
    setLockStatus(status);
    return status;
  }
  useEffect(() => { if (hydrated) refreshLockStatus(); }, [hydrated]);
  // Contacts may not change while the native monitor is armed. Stop first, then save.
  async function changeContacts(next) {
    if (contactEditing.current || running.current || emergencyRunning.current || alarmLocked.current) {
      notice('Please try again','Finish the current safety or contact action before editing contacts.'); return false;
    }
    contactEditing.current=true;
    try {
      if (nativeReady()) {
        const status=await getLockMonitorStatus();
        if (status.active || status.checking) { notice('Stop safety monitoring first','Stop the monitor before changing trusted contacts.'); return false; }
        await stopLockMonitoring();
        const numbers=next.filter(x=>x.kind==='contact');
        if(numbers.length>10) throw Error('Native monitoring supports at most ten emergency contacts.');
        const count=await updateLockContacts(numbers);
        if (count!==new Set(numbers.map(x=>x.phone)).size) throw Error('Native contact list could not be verified.');
        setLockStatus({active:false,lastEvent:'Contacts updated; monitoring off'});
      }
      patch({contacts:next,safety:{...model.safety,enabled:false,lockMonitoring:false}}); return true;
    } catch(e) { notice('Contact change not applied',e.message); return false; }
    finally { contactEditing.current=false; }
  }

  function notice(title, body) { Alert.alert(title, body, [{ text: 'OK' }]); }
  function patch(changes) { setModel(v => ({ ...v, ...changes })); }
  const safetyLocationOwnerRef=useRef(safetyLocationOwner); safetyLocationOwnerRef.current=safetyLocationOwner;
  function chosenSafetyLocation(){return activeSafetyVenue(currentModel.current,safetyLocationOwnerRef.current);}
  async function changeSafetyLocation(action,place){
    const owner=safetyLocationOwner;
    // TISVIKE_LOCATION_ADD_LIVE_V1
    if(!owner||!hydrated||running.current||emergencyRunning.current||alarmLocked.current){notice("Location not saved","Finish the current safety action, then try again.");return false;}
    let saved=false;
    await execute(async()=>{
      // Adding a saved place never changes the currently armed native fallback.
      if(nativeReady()&&action!=='add'){
        const status=await getLockMonitorStatus();
        if(status.active||status.checking)throw Error('Stop the safety monitor before changing your location.');
      }
      if(owner!==safetyLocationOwnerRef.current)throw Error('Account changed. Open the location settings again.');
      const current=currentModel.current, all=current.safetyVenues||[], own=all.filter(v=>v.owner===owner);
      if(action==='add'){
        if(own.length>=8||all.length>=80)throw Error('Saved location limit reached. Remove an existing location.');
        const item=cleanSafetyVenue({...place,owner,id:Date.now()+'-'+Math.random().toString(36).slice(2,9)});
        if(!item)throw Error('Choose valid coordinates and a location name.');
        patch({safetyVenues:[...all,item]});
        saved=true;
      }else if(action==='lock'){
        if(!own.some(v=>v.id===place?.id))throw Error('Choose one of your saved locations.');
        patch({safetyVenueLock:newSafetyLock(owner,place.id)});
      }else if(action==='unlock'){
        if(current.safetyVenueLock?.owner===owner)patch({safetyVenueLock:null});
      }else if(action==='remove'){
        if(!own.some(v=>v.id===place?.id))return;
        patch({safetyVenues:all.filter(v=>!(v.owner===owner&&v.id===place.id)),safetyVenueLock:current.safetyVenueLock?.owner===owner&&current.safetyVenueLock?.venueId===place.id?null:current.safetyVenueLock});
      }
    });
    return saved;
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await loadData();
        if (alive) setModel({...data,safety:{...data.safety,enabled:false}}); // Re-arm explicitly using native monitoring after upgrade.
      } catch (e) {
        // Avoid overwriting corrupt/unreadable data with empty defaults.
        if (alive) { setLoadError(e.message); return; }
      }
      if (alive) setHydrated(true);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const handle = setTimeout(() => {
      saveData(model).catch(e => notice('Could not save settings', `${e.message}\nCheck storage space and restart the app before relying on stored contacts.`));
    }, 250);
    return () => clearTimeout(handle);
  }, [model, hydrated]);

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [tab, feature, mode, !!model.trip]);
  function navigate(next) {
    const destination=resolveRoute(mode, next);
    if(mode==='guest')setGuestAccess(destination.tab==='sos'||destination.tab==='profile');
    setTab(destination.tab); setFeature(null);
  }
  useEffect(()=>{setDriverDemo(INITIAL_DRIVER_DEMO);setGuestAccess(false);},[mobileAccount.user?.id]);
  useEffect(()=>{
    // Never hide Safe Now or an active safety tool during account recovery.
    if(tab==='sos'||feature)return;
    if(mode!=='guest'||tab==='requests')setTab('home');
  },[mode]);
  function openTool(next) { if(mode==='guest')setGuestAccess(true);setTab('profile'); setFeature(next); }
  function ride(trusted) { setRideType(trusted ? 'trusted' : 'other'); navigate('ride'); }
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (feature) { setFeature(null); return true; }
      if (tab !== 'home') { navigate('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [tab, feature, mode]);

  async function execute(work) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try { await work(); }
    catch (e) { notice('Action unavailable', e?.message || 'Please try again.'); }
    finally { running.current = false; setBusy(false); }
  }

  // Use the supplied voice prompt for each check, with a short pause between repeats.
  // The large 'I AM OK' button is retained for clarity and accessibility.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!alarm) { try { safetyAudio.pause(); } catch (_) {} return; }
    let cancelled = false;
    try {
      safetyAudio.loop = true;
      safetyAudio.seekTo(0)
        .then(() => { if (!cancelled) safetyAudio.play(); })
        .catch(() => { if (!cancelled) safetyAudio.play(); });
    } catch (_) { /* countdown and cancel must work even if audio fails */ }
    return () => { cancelled = true; try { safetyAudio.pause(); } catch (_) {} };
  }, [!!alarm, safetyAudio]);

  // IMPORTANT: detection is foreground-only. Android does not guarantee JS sensor
  // callbacks while locked, asleep, or terminated. Do not claim otherwise.
  function cancelAlert() {
    alarmLocked.current = false;
    Vibration.cancel();
    setAlarm(null);
  }
  function armAlert(reason, drill = false) {
    if (alarmLocked.current || emergencyRunning.current) return false;
    const testOnly = drill || model.safety.testMotion === true;
    if (!testOnly && (!model.safety.enabled || !nativeReady() || !emergencyContacts.length ||
      (!model.safety.automaticSms && !model.safety.automaticCall))) return false;
    alarmLocked.current = true;
    setAlarm({ reason, seconds: 15, drill: testOnly });
    Vibration.vibrate([0, 200, 200, 250]);
    return true;
  }
  detectRef.current = armAlert;
  // A real hardware hold is required for shake; fall stays independent.
  useEffect(() => {
    const mode = hydrated && model.safety.shake ? (lockStatus.active ? 2 : appActive && (model.safety.enabled || model.safety.testMotion) ? 1 : 0) : 0;
    configureShakeGate(mode);
  }, [hydrated,appActive,model.safety.shake,model.safety.enabled,model.safety.testMotion,lockStatus.active]);
  useEffect(() => {
    // Settings changes cannot carry a previously armed window into a new mode or recipient list.
    clearShakeArm();
  },[model.safety.enabled,model.safety.testMotion,model.safety.shake,model.safety.fall,model.safety.shakeSensitivity,model.safety.automaticSms,model.safety.automaticCall,model.contacts,lockStatus.active,lockStatus.testOnly]);
  useEffect(()=>{
    if(!hydrated||!appActive){setShakeSeconds(0);return;}
    const refresh=()=>setShakeSeconds(shakeArmSeconds());
    refresh(); const id=setInterval(refresh,350);return()=>clearInterval(id);
  },[hydrated,appActive]);
  useEffect(()=>{
    if(!hydrated||!appActive||!lockStatus.active)return;
    const id=setInterval(refreshLockStatus,5000);return()=>clearInterval(id);
  },[hydrated,appActive,lockStatus.active]);
  useEffect(()=>()=>configureShakeGate(0),[]);
  useEffect(()=>{
    const deadline=model.timer?.endAt;
    if(!hydrated||!appActive||alarm||!deadline)return;
    const tick=()=>{
      if(Date.now()<deadline||timerNotified.current===deadline)return;
      timerNotified.current=deadline;
      patch({timer:{...model.timer,endAt:0,remaining:0}});
      notice('Time to check in','Take a moment to plan your trip home. This reminder does not indicate sobriety or fitness to drive.');
    };
    tick(); const id=setInterval(tick,1000); return()=>clearInterval(id);
  },[hydrated,appActive,!!alarm,model.timer?.endAt]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
      if (state === 'active') refreshLockStatus();
      if (state !== 'active') {
        // Do not silently dispatch when foreground controls are inaccessible.
        alarmLocked.current = false;
        setAlarm(null);
      }
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    let live = true;
    Accelerometer.isAvailableAsync().then(available => { if (live) setMotionAvailable(available); })
      .catch(() => { if (live) setMotionAvailable(false); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!hydrated || lockStatus.active || (!model.safety.enabled && !model.safety.testMotion) || !appActive) return;
    let listening = true;
    let subscription = null;
    Accelerometer.isAvailableAsync().then(available => {
      if (!listening) return;
      setMotionAvailable(available);
      if (!available) return;
      Accelerometer.setUpdateInterval(45); // recognize gentler, faster reversals
      const detector = createMotionDetector({
        sensitivity: model.safety.shakeSensitivity,
        shakeToken: () => model.safety.shake ? shakeArmToken() : 0,
        onShake: token => { if (alarmLocked.current || emergencyRunning.current) return false; if (!consumeShakeArm(token)) return false; return detectRef.current?.('Triple shake') === true; },
        fallEnabled: () => model.safety.fall,
        onFall: () => { if (model.safety.fall) detectRef.current?.('Possible fall'); },
      });
      subscription = Accelerometer.addListener(sample => {
        detector.feed(sample);
        const now = Date.now();
        if (now - lastStatsAt.current > 600) {
          lastStatsAt.current = now;
          const g = Math.sqrt(sample.x**2 + sample.y**2 + sample.z**2);
          setMotionStats(v => ({ samples: v.samples + 1, g: Number.isFinite(g) ? g.toFixed(2) : '--' }));
        }
      });
    }).catch(() => { if (listening) setMotionAvailable(false); });
    return () => { listening = false; subscription?.remove(); };
  }, [hydrated, model.safety.enabled, model.safety.testMotion, model.safety.shake, model.safety.fall, model.safety.shakeSensitivity, appActive, lockStatus.active]);

  useEffect(() => {
    if (!alarm) return;
    if (alarm.seconds > 0) {
      const t = setTimeout(() => setAlarm(current => current ? { ...current, seconds: current.seconds - 1 } : null), 1000);
      return () => clearTimeout(t);
    }
    alarmLocked.current = false;
    const pending = alarm;
    setAlarm(null);
    if (pending.drill) {
      notice('Test complete', 'No SMS or call was made. Detection and phone permissions still need physical testing.');
      return;
    }
    if (!activeRef.current) return; // never dispatch from an inaccessible background alert
    void deliverAlert(pending.reason);
  }, [alarm]);

  async function deliverAlert(reason, manual = false, approved = null) {
    if (emergencyRunning.current) { notice('Safety action in progress','An emergency action is already being attempted.'); return; }
    emergencyRunning.current=true;
    try {
      const result = await runEmergency({ contacts: emergencyContacts, automaticSms: approved ? approved.sms : manual || model.safety.automaticSms, automaticCall: approved ? approved.calls : manual || model.safety.automaticCall, reason, dispatch: dispatchEmergency, fallback: chosenSafetyLocation() });
      const summary = `${result.submitted.length} SMS requests submitted; ${result.failed.length} failed. ` +
        `Call status: ${result.call}. Incident: ${result.incidentState || "unknown"}. Android acceptance is NOT proof of SMS delivery or an answered call.` + (result.journalDegraded ? " Emergency journal unavailable; history may be incomplete." : "");
      patch({ safetyEvents: [{ at: new Date().toISOString(), reason, result: summary }, ...model.safetyEvents].slice(0, 15) });
      notice(result.failed.length ? 'Check alert failures' : 'Safety actions attempted', summary +
        (result.failed.length ? `\n${result.failed.join('\n')}` : '') +
        '\nCall emergency services yourself if you are in danger.');
    } catch (e) {
      notice('Automatic SOS failed', `${e.message}\nUse Call trusted contact or open the SMS composer below.`);
    } finally { emergencyRunning.current=false; }
  }
  async function enableAutomaticAlerts() {
    // Real automatic monitoring is native, not a screen-dependent JS timer.
    return toggleLockMonitor('real');
  }
  async function toggleLockMonitor(mode) {
    if (contactEditing.current) { notice('Contact change in progress','Finish saving contacts first.'); return; }
    if (mode === 'stop') {
      // Stop must not wait behind a map or ride operation.
      try {
        await stopLockMonitoring();
        setLockStatus({active:false,lastEvent:'Monitoring stopped by user'});
        cancelAlert(); patch({safety:{...model.safety,enabled:false,lockMonitoring:false}});
        notice('Lock-screen monitor stopped','New automatic alerts are disabled. Already submitted messages cannot be recalled.');
      } catch(e) { notice('Stop failed',e.message); }
      return;
    }
    const dryRun = mode === 'test';
    if (!dryRun && !model.safety.automaticSms && !model.safety.automaticCall) { notice('Choose alert actions','Enable SMS, calling or both first.'); return; }
    if (model.safety.testMotion) { notice('Turn off motion test', 'Turn off Motion test only before enabling automatic emergency actions.'); return; }
    if (!dryRun && !emergencyContacts.length) { notice('Add emergency contacts', 'Save at least one consenting emergency contact first.'); return; }
    if (!nativeReady()) { notice('Native module missing', nativeDiagnostic()); return; }
    Alert.alert(dryRun?'Start safe lock-screen test?':'Start REAL lock-screen safety monitoring?',
      dryRun?'This TEST plays the voice, displays an I AM OK notification and finishes after 15 seconds. NO SMS or calls can be made. Persistent monitoring uses extra battery.':
      `Tisvike will show a persistent notification and use extra battery. An armed shake or possible fall may attempt ${model.safety.automaticSms?'SMS':''}${model.safety.automaticSms&&model.safety.automaticCall?' and ':''}${model.safety.automaticCall?'calling':''} after a 15-second audible check. Cancel from the lock-screen notification. ${model.safety.voiceCheck?"Voice cancellation is experimental; the microphone listens after the prompt. Nearby speech may be mistaken for yours. ":""}Android restrictions may interrupt monitoring; charges may apply.`,[
        {text:'Not now',style:'cancel'},
        {text:'I agree - start',onPress:()=>execute(async()=>{
          if(contactEditing.current || JSON.stringify(currentModel.current.contacts)!==JSON.stringify(model.contacts) || JSON.stringify(currentModel.current.safety)!==JSON.stringify(model.safety)) throw Error('Safety configuration changed. Confirm again.');
          // SAFETY_VOICE_RECOVERY_V1
          const monitorRequest = await startLockMonitoring(emergencyContacts, model.safety, dryRun, chosenSafetyLocation());
          const voiceFallback = monitorRequest === 'monitor_requested_voice_fallback';
          // Native service may need a moment before writing its heartbeat.
          await new Promise(resolve=>setTimeout(resolve,1400));
          const status=await refreshLockStatus();
          if (!status.active) { await stopLockMonitoring(); throw new Error('Android has not confirmed monitoring. Check notification settings and try again.'); }
          patch({safety:{...model.safety,enabled:false,testMotion:false,automaticSms:model.safety.automaticSms,automaticCall:model.safety.automaticCall,voiceCheck:voiceFallback?false:model.safety.voiceCheck,lockMonitoring:true}});
          if(voiceFallback){
            notice(dryRun?'Lock-screen TEST active - button only':'Lock-screen LIVE monitoring - button only',dryRun?'Offline voice is unavailable. This test uses the I AM OK notification button only and cannot send SMS or make calls.':'Voice cancellation is OFF. Use the I AM OK notification button to cancel. Your approved SMS/call actions are enabled.');
            return;
          }
          notice(dryRun?'Lock-screen TEST active':'Lock-screen LIVE monitoring started',dryRun?'While Tisvike is open, hold Volume UP until it vibrates, then lock and shake within 20 seconds. Test only: no SMS or calls. Hardware hold and lock-screen behavior require device verification.':'A persistent Tisvike notification should now appear. Enabled emergency actions are attempted after an unanswered check. Android may stop the service.');
        })},
      ]);
  }
  function changeSafety(field, value) {
    if(field==='enabled' && !value && lockStatus.active && !lockStatus.testOnly){ void toggleLockMonitor('stop'); return; }
    if (lockStatus.active && ['testMotion', 'enabled', 'shake', 'fall', 'shakeSensitivity', 'automaticSms', 'automaticCall', 'voiceCheck'].includes(field)) {
      notice('Stop monitoring first', 'Stop the native lock-screen monitor before changing safety settings or starting a motion test.'); return;
    }
    // SAFETY_VOICE_CHECK_V1
    if (field === 'voiceCheck' && value) {
      Alert.alert('Enable experimental voice cancellation?', 'The microphone listens only during a safety check. Nearby voices may be mistaken for yours. Test before relying on this. Unclear speech or no response will not cancel an alert. The I AM OK button remains available.', [
        {text:'Cancel',style:'cancel'}, {text:'Enable',onPress:()=>{if(!lockStatus.active)patch({safety:{...currentModel.current.safety,voiceCheck:true}})}}
      ]); return;
    }
    if (field === 'testMotion') {
      cancelAlert();
      patch({ safety: { ...model.safety, testMotion: value, enabled: false } });
      if (value) notice('Motion test active', 'While Tisvike is open, hold Volume UP until it vibrates, then shake three times within 20 seconds. The audio/countdown test NEVER sends SMS or places calls.');
      return;
    }
    if (field === 'enabled' && value) { enableAutomaticAlerts(); return; }
    if (field === 'enabled' && !value) { cancelAlert(); }
    if (field === 'automaticCall' && value) {
      if (!emergencyContacts.length) { notice('Save a contact first', 'Automatic calls need a consenting emergency contact.'); return; }
      Alert.alert('Allow an automatic call?', 'After a 15-second unanswered shake/fall check, Tisvike can call your FIRST trusted emergency contact. It cannot verify that the call is answered.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Allow', onPress: () => execute(async () => {
          const status = await requestSafetyPermissions({ sms: false, calls: true });
          if (!status.callGranted) { notice('Permission not granted', 'Android denied CALL_PHONE, so automatic calling remains off.'); return; }
          patch({ safety: { ...model.safety, automaticCall: true } });
        }) },
      ]);
      return;
    }
    if (field === 'automaticSms' && value && model.safety.enabled) {
      execute(async () => {
        const status = await requestSafetyPermissions({ sms: true, calls: false });
        if (status.smsGranted) patch({ safety: { ...model.safety, automaticSms: true } });
        else notice('SMS blocked', 'Android denied direct SMS permission. Automatic calling can still work independently.');
      });
      return;
    }
    if ((field === 'automaticCall' || field === 'automaticSms') && !value && model.safety.enabled &&
        !model.safety[field === 'automaticCall' ? 'automaticSms' : 'automaticCall']) {
      cancelAlert();
      patch({ safety: { ...model.safety, [field]: false, enabled: false } });
      notice('Monitoring paused', 'Both automatic delivery actions are off, so no automatic alert can be dispatched.');
      return;
    }
    patch({ safety: { ...model.safety, [field]: value } });
  }

  function contactFor(id) { return model.contacts.find(x => x.id === id); }

  async function getGps() {
    await execute(async () => {
      const location = await currentPosition();
      setPosition(location);
      const accuracy = Number.isFinite(location.coords.accuracy) ? ` (about ${Math.round(location.coords.accuracy)} m accuracy)` : '';
      notice('Location ready', `Your position was obtained${accuracy}. It stays on this device while the app is open.`);
    });
  }

  async function call(number) {
    await execute(async () => { await openPhone(number); });
  }

  async function sms(numbers, message) {
    await execute(async () => {
      const result = await openSms(numbers, message);
      if (result?.result === 'cancelled') notice('Message not sent', 'You closed the SMS composer.');
      else notice('Check your Messages app', 'Your phone opened the SMS composer. Tisvike cannot confirm delivery, especially on Android.');
    });
  }

  async function shareLocation() {
    await execute(async () => {
      const loc = await currentPosition();
      setPosition(loc);
      await shareText(composeSafetyText('Here is my current location.', loc));
      notice('Share panel opened', 'Select a person and send the message yourself. This is a single location snapshot, not live tracking.');
    });
  }

  async function openEmergencyComposer() {
    if (!emergencyContacts.length) { notice('Add a contact', 'Save a consenting trusted contact in Profile first.'); return; }
    await execute(async () => {
      const result = await fallbackSms(emergencyContacts, chosenSafetyLocation());
      notice(result?.result === 'cancelled' ? 'Composer closed' : 'Check Messages', result?.result === 'cancelled' ? 'No send confirmed.' : 'Press Send in your SMS app. Tisvike cannot confirm delivery.');
    });
  }

  async function prepareSOS() {
    stopInzwi();
    if (!emergencyContacts.length) { notice('Add an emergency contact','Save a trusted contact in Profile first.'); return; }
    if (emergencyRunning.current) { notice('Safety action in progress','An emergency action is already being attempted.'); return; }
    Alert.alert('Send SOS and call?', `Tisvike will try to send: "Please come pick me up, I'm at [GPS]" to saved contacts, then call the first contact. SMS may cost money; GPS may be unavailable. Android may block direct calls.`, [
      {text:'Cancel',style:'cancel'},
      {text:'SEND SOS + CALL',style:'destructive',onPress:async()=>{
        if(emergencyRunning.current) return;
        try {
          if(nativeReady()) {
            const status=await getLockMonitorStatus();
            if(status.checking){notice('Safety check already active','Use the native safety notification to manage the pending check.');return;}
            const perm=await requestSafetyPermissions({sms:true,calls:true});
            if(perm.smsGranted||perm.callGranted){
              if(contactEditing.current||JSON.stringify(currentModel.current.contacts)!==JSON.stringify(model.contacts)) throw Error('Contact configuration changed; confirm again.');
              if((await getLockMonitorStatus()).checking){notice('Safety check already active','Use the native notification to manage the pending check.');return;}
              cancelAlert();
              await deliverAlert('Manual SOS',true,{sms:perm.smsGranted,calls:perm.callGranted});
              if(!perm.smsGranted||!perm.callGranted) notice('Some permissions unavailable','Use the manual SMS or call action for the missing channel.');
              return;
            }
          }
          await fallbackSms(emergencyContacts, chosenSafetyLocation());
        } catch(e){notice('Emergency action unavailable',e.message);}
      }},
    ]);
  }

  async function checkIn() {
    if (!model.trip) { notice('No journey in progress', 'Start a journey from the Ride screen first.'); return; }
    const item = { at: new Date().toISOString(), destination: model.trip.destination };
    patch({ checkIns: [item, ...model.checkIns].slice(0, 20) });
    if (!emergencyContacts.length) { notice('Check-in saved', 'Saved on this phone. Add a contact in Profile if you want to text someone.'); return; }
    await sms(emergencyContacts.map(x => x.phone),
      `Tisvike: I checked in safely at ${new Date().toLocaleTimeString()}. My journey destination is ${model.trip.destination}. Please call me if needed.`);
  }

  async function requestPickup({place,driver}) {
    if (!place || !driver) { notice('Choose a place and driver', 'Set up saved places and a trusted driver first.'); return; }
    const owner=mode==='user'?mobileAccount.user?.id:null;
    PlatformAlert.alert(`Ask ${driver.name} to pick you up?`,
      `Pickup: your current GPS location. Destination: ${place.label}.\nWhen connected, the request is delivered in Tisvike. SMS is the fallback. Your accepted Trusted Users can monitor the assigned driver after acceptance and download the completed journey report with recorded GPS samples. Live tracking ends at completion or cancellation.`,[
      {text:'Cancel',style:'cancel'},
      {text:'Ask driver',onPress:()=>execute(async()=>{
        let gps=null;try{const permission=await RideLocation.requestForegroundPermissionsAsync();if(permission.status==='granted')gps=await currentPosition({quick:true});}catch(_){}
        if(owner!==rideOwner.current)return;
        setPosition(gps);
        const requestId=pickupRequestId(), destination=String(place.label||'').replace(/[^ -~]/g,' ').replace(/\s+/g,' ').trim().slice(0,64);
        const message=createPickupSms(place,gps,requestId),pickup=message.split('\n')[1].slice(8),drop=message.split('\n')[3].slice(6);
        let onlineSent=false,attempted=false;
        if(owner&&mobileAccount.status==='signedIn'&&mobileAccount.onlineConfirmed===true){
          attempted=true;try{const r=await getAvailabilityService().run({op:'onlineRide.create',requestId,driverPhone:driver.phone,destination,pickup,drop});
            if(r.delivered===true&&r.requestId===requestId)onlineSent=true;
            else if(r.reason==='driver_off_duty'||r.reason==='driver_verification_required'){PlatformAlert.alert('Driver unavailable',r.reason==='driver_off_duty'?'This driver is not accepting rides. Choose another driver.':'This driver has not completed verification for internet rides. Choose a verified driver.');return;}
            else if(r.reason==='driver_not_registered')attempted=false;else throw Error('online_request_unconfirmed');
          }catch(e){if(['access_denied','sign_in_required','invalid_request','ways_request_limit','ride_request_conflict'].includes(e?.message)){PlatformAlert.alert('Ride request not sent','Check your account and request details before trying again.');return;}}
        }
        if(owner!==rideOwner.current)return;
        if(!onlineSent){
          if(Platform.OS==='web'){PlatformAlert.alert('SMS fallback unavailable','Use a physical Android phone to send an SMS pickup request. An internet request may be pending if the response was interrupted.');if(!attempted)return;}
          else{
            let sentDirect=false;
            if(nativeReady()){const status=await requestSafetyPermissions({sms:true,calls:false});if(status.smsGranted){try{await sendDirectSms(driver.phone,message);sentDirect=true;}catch(_){}}}
            if(!sentDirect){const result=await openSms([driver.phone],message);if(result?.result==='cancelled'&&!attempted){notice('Pickup request cancelled','No journey was started.');return;}
              if(result?.result!=='sent'&&!attempted){const confirmed=await new Promise(resolve=>Alert.alert('Did you send the pickup message?','SMS sending was not confirmed.',[{text:'Not sent',style:'cancel',onPress:()=>resolve(false)},{text:'I sent it',onPress:()=>resolve(true)}],{cancelable:true,onDismiss:()=>resolve(false)}));if(!confirmed)return;}}
          }
        }
        if(owner!==rideOwner.current)return;
        if(Platform.OS!=='web')await speakStayPut().catch(()=>false);
        if(owner!==rideOwner.current)return;
        patch({trip:{destination:place.label,destLat:place.lat,destLon:place.lon,startedAt:new Date().toISOString(),mode:'trusted',driverName:driver.name,requestId,owner,delivery:onlineSent?'online':attempted?'unconfirmed':'sms'}});
        navigate('ride');
        PlatformAlert.alert(onlineSent?'Ride request sent':'Pickup request',onlineSent?'Waiting for your driver to accept in Tisvike. Stay at your pickup point.':Platform.OS==='web'?'Internet delivery was not confirmed. Check the request status before trying again.':'SMS fallback was opened or submitted. Delivery is not guaranteed. Stay in a safe place.');
      })},
    ]);
  }
  function endTrip() {
    PlatformAlert.alert('End journey?', 'This clears your local journey view only. The driver must complete or cancel an accepted trip to stop Ways tracking.', [
      { text: 'Keep journey', style: 'cancel' },
      { text: 'End journey', onPress: () => patch({ trip: null }) },
    ]);
  }
  async function shareJourney() {
    if (!model.trip) return;
    await execute(async () => {
      const loc = await currentPosition();
      setPosition(loc);
      await shareText(composeSafetyText(`I'm travelling to ${model.trip.destination}.`, loc));
      notice('Share panel opened', 'You must select the recipient and send. This is not continuous or automatic trip tracking.');
    });
  }

  const driverPickup=useDriverPickup({owner:mode==='driver'?mobileAccount.user?.id:null,online:mode==='driver'&&mobileAccount.status==='signedIn'&&mobileAccount.onlineConfirmed===true,settled:mode==='driver'||mode==='user'||mode==='trusted_user'||mobileAccount.status==='signedOut',blocked:!!alarm||!!lockStatus.checking,notice});
  // TISVIKE_P06A_SCHEDULED_UI
  const [plannedOpen,setPlannedOpen]=useState(false);
  useEffect(()=>{setPlannedOpen(false);},[mode,mobileAccount.user?.id]);
  const scheduled=useScheduledRides({owner:['user','driver'].includes(mode)?mobileAccount.user?.id:null,role:mode,online:mobileAccount.status==='signedIn'&&mobileAccount.onlineConfirmed===true,blocked:!!alarm||!!lockStatus.checking||!!driverPickup.prompt,notice:(t,m)=>PlatformAlert.alert(t,m),onStarted:()=>driverPickup.refresh(true)});
  const waysDriverStatus=useWaysDriver({owner:driverPickup.owner,online:driverPickup.online,summary:driverPickup.summary,notice});
  const rideStatus=usePassengerRide({owner:mode==='user'?mobileAccount.user?.id:null,online:mode==='user'&&mobileAccount.onlineConfirmed===true,trip:model.trip,notice:(t,m)=>PlatformAlert.alert(t,m)});
  useTrustedRideNotice({owner:mode==='trusted_user'?mobileAccount.user?.id:null,online:mode==='trusted_user'&&mobileAccount.onlineConfirmed===true,notice:(t,m)=>PlatformAlert.alert(t,m)});
  if (loadError) return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#FFFFFF' }}>
      <Label color="#CF2738" size={24} weight="900">Could not load saved data</Label>
      <Label color="#17243A" size={15} style={{ marginTop: 12, lineHeight: 23 }}>{loadError}</Label>
      <Label color="#66748A" size={13} style={{ marginTop: 16 }}>Saved data has NOT been overwritten. Restart the app and inspect its local storage before making changes.</Label>
    </View>
  );
  if (!hydrated) return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: c.canvas }}>
      <Brand c={c} onPress={() => {}} />
      <ActivityIndicator size="large" color={c.blue} style={{ marginTop: 24 }} />
      <Label color={c.muted} size={13} weight="600" style={{ marginTop: 18 }}>Loading Tisvike...</Label>
    </View>
  );

  const shownTab=visibleWorkspaceTab(mode,tab,guestAccess);
  const showAuth=mode==='guest'&&shownTab==='home';
  let screen;
  if(showAuth){
    screen=<AuthScreen c={c} account={mobileAccount} role={mobileRole} onSafety={()=>navigate('profile')} onSOS={()=>navigate('sos')}/>;
  } else if (mode==='trusted_user'&&['home','people','ways','alerts'].includes(shownTab)) {
    screen=<TrustedWorkspace key={mobileAccount.user?.id} c={c} account={mobileAccount} tab={shownTab} onNavigate={navigate}/>;
  } else if (shownTab === 'home' && mode === 'driver') {
    screen = <DriverDashboard c={c} onNavigate={navigate} onTool={openTool} account={mobileAccount} demo={driverDemo} onEvent={driverEvent} />;
  } else if (shownTab === 'requests' && mode === 'driver') {
    screen = <DriverPickupPanel key={mobileAccount.user?.id+':requests'} c={c} pickup={driverPickup} kind="requests" onCall={call} onDirections={destination=>execute(()=>openDirections(destination))} onSOS={()=>navigate('sos')}/>;
  } else if (shownTab === 'earnings' && mode === 'driver') {
    screen = <DriverPickupPanel key={mobileAccount.user?.id+':earnings'} c={c} pickup={driverPickup} kind="earnings"/>;
  } else if (shownTab === 'trips') {
    screen = mode==='driver'
      ? <DriverPickupPanel key={mobileAccount.user?.id+':trips'} c={c} pickup={driverPickup} kind="trips"/>
      : <Journeys c={c} mode={mode} model={model} onRide={()=>ride(true)} />;
  } else if (shownTab === 'home') {
    screen = <Home c={c} voiceSetup={mode==='user'&&inzwiOwner&&!feature&&!model.trip&&!alarm&&!lockStatus.active&&!lockStatus.checking?<InzwiSetup key={inzwiOwner} c={c} owner={inzwiOwner} onOpen={()=>openTool('voice')}/>:null} safetyLocation={safetyLocationOwner&&hydrated?<SafetyLocationPanel key={safetyLocationOwner} c={c} model={model} owner={safetyLocationOwner} onChange={changeSafetyLocation} onGps={()=>currentPosition()} nativeSupported={nativeSafetyLocationAvailable()} monitorActive={lockStatus.active||lockStatus.checking}/>:null} trip={model.trip} onTool={openTool} onRide={() => ride(true)} onTrusted={() => ride(true)}
      onSOS={() => navigate('sos')} onContacts={() => navigate('profile')} onCheckIn={checkIn} />;
  } else if (shownTab === 'ride') {
    screen = <Ride c={c} trip={model.trip} places={model.places} drivers={trustedDrivers} onTool={openTool} rideType={rideType} contacts={emergencyContacts} accountId={mobileAccount.user?.id} accountOnline={mobileAccount.status==='signedIn'&&mobileAccount.onlineConfirmed===true}
      rideStatus={rideStatus} onRequest={requestPickup} onEnd={endTrip} onCall={call} onFind={() => execute(findNearbyTransport)}
      onDirections={destination => execute(() => openDirections(destination))} onShare={shareJourney}
      onSafe={checkIn} onSOS={() => navigate('sos')} onProfile={() => navigate('profile')} notice={notice} />;
  } else if (shownTab === 'sos') {
    screen = <SOS c={c} contacts={emergencyContacts} emergencyNumber={model.emergencyNumber} onTool={openTool}
      onCall={call} onSOS={prepareSOS} onShare={shareLocation} onContacts={() => navigate('profile')}
      notice={notice} busy={busy} safety={model.safety} appActive={appActive}
      motionAvailable={motionAvailable} nativeAvailable={nativeReady()} lockStatus={lockStatus}
      onTest={() => armAlert('Test alarm', true)} onCancel={cancelAlert} />;
  } else if (feature) {
    screen = feature==='my-vehicle'&&mode==='driver'
      ? <MyVehicle key={mobileAccount.user.id} snapshot={vehicleSnapshot} onRegister={()=>openTool('vehicle-registration')} onBack={()=>navigate('home')}/>
      : feature==='vehicle-registration'&&mode==='driver'
      ? <RegisterVehicle key={mobileAccount.user.id} c={c} account={mobileAccount} onBack={()=>navigate('home')} notice={notice} />
      : feature === 'facts' || feature === 'assistant'
      ? <Feature key={feature} type={feature} c={c} goBack={() => setFeature(null)} onHelp={() => navigate('sos')} />
      : <Tools key={feature} type={feature} c={c} accountId={mobileAccount.user?.id} model={model} patch={patch} voiceRide={mode==='user'?<InzwiPanel c={c} account={mobileAccount} notice={notice} onReviewRide={()=>navigate('ride')}/>:null}
          goBack={() => feature === 'tools' ? setFeature(null) : setFeature('tools')}
          onTool={openTool} onNavigate={navigate} onHelp={() => navigate('sos')}
          onTest={() => armAlert('Test alarm', true)} onMotion={changeSafety}
          onLock={toggleLockMonitor} lockStatus={lockStatus} onCall={call} shakeSeconds={shakeSeconds} volumeAvailable={volumeGateAvailable()}
          onSms={openEmergencyComposer} notice={notice} />;
  } else {
    screen = <>{mode!=='guest'?<><AccountPanel c={c} account={mobileAccount} /><RolePanel key={mobileAccount.user?.id||'guest'} c={c} account={mobileAccount} role={mobileRole}/></>:null}<Profile registeredPeople={mode==='user'?<TrustedPeople key={mobileAccount.user?.id+':registered'} c={c} account={mobileAccount} role="user" compact/>:null} c={c} model={model} patch={patch} onChangeContacts={changeContacts} onFeature={setFeature} notice={notice}
      onCall={call} onChangeSafety={changeSafety} nativeAvailable={nativeReady()} nativeDetails={nativeDiagnostic()} appActive={appActive} motionAvailable={motionAvailable} motionStats={motionStats} onGetGPS={()=>currentPosition()} onLockMonitor={toggleLockMonitor} lockStatus={lockStatus} /></>;
  }
  if((mode==='user'&&shownTab==='ride')||(mode==='driver'&&shownTab==='requests')){
    screen=plannedOpen?<><Action c={c} title="Back to immediate rides" tone="outline" onPress={()=>setPlannedOpen(false)}/><ScheduledRidesPanel key={mobileAccount.user?.id} c={c} s={scheduled} places={model.places||[]} drivers={trustedDrivers} onGps={()=>currentPosition()} onDirections={p=>execute(()=>openDirections(p))} onTrips={()=>{setPlannedOpen(false);navigate('requests');}} newId={pickupRequestId}/></>:<><Action c={c} title={mode==='driver'?'Scheduled rides':'Plan My Ride'} icon="clock" onPress={()=>setPlannedOpen(true)}/>{screen}</>;
  }
  if(mode==='driver'&&shownTab==='profile'&&!feature){screen=<DriverProfile key={mobileAccount.user.id} c={c} account={mobileAccount} onTool={openTool} onNavigate={navigate}>{screen}</DriverProfile>;}

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <StatusBar barStyle="dark-content" backgroundColor={c.canvas} />
      {!showAuth?<View style={[styles.appTop, { paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 18) + 9 : 55, borderBottomColor: c.border, backgroundColor: c.canvas }]}>
        {mode==='driver'?<DriverHeader back={shownTab!=='home'} registration={feature==='vehicle-registration'} onBack={()=>navigate('home')} onHome={()=>navigate('home')} onSOS={()=>navigate('sos')} safetyActive={!!(model.safety.enabled||lockStatus.active)}/>:<View style={styles.topInside}>
          <Brand c={c} onPress={() => navigate('home')} />
          <View style={{ alignItems: 'flex-end' }}>
            <Label color={model.safety.enabled ? c.red : c.orange} size={11} weight="900">{lockStatus.active?(lockStatus.testOnly?'LOCK TEST ONLY':'LOCK MONITOR ON'):model.safety.testMotion&&appActive&&motionAvailable?'MOTION TEST ON':model.safety.enabled&&appActive&&motionAvailable?'SOS MONITOR ON':'SAFETY TOOLS'}</Label>
            <Label color={c.muted} size={10}>{busy?'Working...':shakeSeconds>0?`Shake armed: ${shakeSeconds}s`:lockStatus.active?'Native service active':(model.safety.testMotion||model.safety.enabled)?'Hold volume up to arm shake':'Not monitoring'}</Label>
          </View>
        </View>}
      </View>:null}
      <KeyboardAvoidingView style={{ flex: 1, paddingTop:showAuth?(Platform.OS==='android'?(StatusBar.currentHeight||18)+8:54):0 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: mode==='driver'?14:30, paddingTop: mode==='driver'?8:20, paddingHorizontal: mode==='driver'?9:18, ...(mode==='driver'?{flexGrow:1}:{}), width: '100%', maxWidth: 500, alignSelf: 'center' }}>
          {mode==='guest'&&!showAuth?<Action c={c} title="Back to sign in" tone="outline" icon="back" onPress={()=>navigate('home')}/>:null}
          {mobileAccount.status==='cached'&&mode!=='guest'?<View style={{borderColor:c.border,borderWidth:1,borderRadius:9,padding:10,marginBottom:12}}><Label color={c.muted} size={12} weight="700">Saved account - online services need a connection</Label></View>:null}
          {mode==='driver'&&waysDriverStatus?<Label color={c.muted} size={12} style={{marginBottom:8}}>{waysDriverStatus}</Label>:null}
          {mode==='driver'&&shownTab!=='sos'?<DriverFontGate>{screen}</DriverFontGate>:screen}
          {mode==='user'&&mobileAccount.user?.id&&model.trip?<JourneySharing key={mobileAccount.user.id+':'+model.trip.startedAt} c={c} contacts={emergencyContacts} visible={shownTab==='ride'} showShortcut={shownTab!=='sos'} onOpen={()=>navigate('ride')} notice={notice}/>:null}
        </ScrollView>
        {mode!=='guest'?<View style={{ alignSelf: 'center', width: '100%', maxWidth: 500 }}>
          {mode==='driver'?(shownTab==='home'||shownTab==='trips'||shownTab==='earnings'||shownTab==='sos'?<DriverBottomNav active={shownTab} onSelect={navigate}/>:null):<BottomNav c={c} active={shownTab} mode={mode} onSelect={navigate} />}
        </View>:null}
      </KeyboardAvoidingView>
      {mode==='driver'&&!alarm&&!driverPickup.prompt?<ScheduledRidePrompt c={c} s={scheduled} onReview={()=>{navigate('requests');setPlannedOpen(true);}}/>:null}
      {mode==='driver'?<DriverPickupModal key={mobileAccount.user?.id} c={c} pickup={driverPickup} onCall={call} onReview={()=>navigate('requests')}/>:null}
      <Modal visible={!!alarm} transparent animationType="fade" onRequestClose={cancelAlert}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 22, backgroundColor: '#102544B8' }}>
          <View style={{ borderRadius: 20, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, padding: 24, alignItems: 'center' }}>
            <Label size={15} color={c.red} weight="900">{alarm?.drill ? 'TEST ONLY - NO SMS OR CALLS' : 'SAFETY CHECK - VOICE PLAYING'}</Label>
            <Label size={24} color={c.ink} weight="900" style={{ marginTop: 12, textAlign: 'center' }}>{alarm?.drill ? 'Motion detected (test)' : 'Motion detected'}</Label>
            <Label size={68} color={c.red} weight="900" style={{ marginTop: 10 }}>{alarm?.seconds ?? 15}</Label>
            <Label size={14} color={c.muted} style={{ textAlign: 'center', marginBottom: 18, lineHeight: 21 }}>
              {alarm?.drill ? 'Voice check is playing. No SMS or calls in test mode.' : 'Tap below if you are safe. Otherwise Tisvike will attempt your enabled SMS and/or call actions. Delivery is not guaranteed.'}
            </Label>
            <View style={{ width: '100%' }}>
              <Action c={c} tone="blue" height={86} title="I AM OK - CANCEL" onPress={cancelAlert} />
              <Action c={c} tone="outline" height={50} title="Replay voice" onPress={() => { safetyAudio.seekTo(0).then(() => safetyAudio.play()).catch(() => {}); }} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  appTop: { borderBottomWidth: 1, paddingBottom: 12, paddingHorizontal: 18 },
  topInside: { alignSelf: 'center', width: '100%', maxWidth: 464, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
