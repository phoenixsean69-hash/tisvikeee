import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, ScrollView, StatusBar, Platform, KeyboardAvoidingView,
  StyleSheet, BackHandler, Alert, ActivityIndicator, AppState, Vibration, Modal,
} from 'react-native';
import { getTheme } from './src/theme';
import { Brand, BottomNav, Label } from './src/components/UI';
import { EMPTY_DATA, loadData, saveData } from './src/data/store';
import {
  currentPosition, openPhone, openSms, shareText, openDirections,
  findNearbyTransport, composeSafetyText,
} from './src/services/device';
import Home from './src/screens/Home';
import Ride from './src/screens/Ride';
import SOS from './src/screens/SOS';
import Profile from './src/screens/Profile';
import Feature from './src/screens/Feature';
import { Accelerometer } from 'expo-sensors';
import { createMotionDetector } from './src/services/motionDetector';
import { nativeReady, requestSafetyPermissions } from './src/services/directAndroid';
import { runEmergency, fallbackSms } from './src/services/autoSafety';

export default function App() {
  const [model, setModel] = useState(EMPTY_DATA);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState('home');
  const [feature, setFeature] = useState(null);
  const [rideType, setRideType] = useState('trusted');
  const [position, setPosition] = useState(null); // Only retained in RAM, never persisted.
  const [busy, setBusy] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [motionAvailable, setMotionAvailable] = useState(true);
  const [alarm, setAlarm] = useState(null);
  const alarmLocked = useRef(false);
  const detectRef = useRef(null);
  const running = useRef(false);
  const scroll = useRef(null);
  const c = useMemo(() => getTheme(model.accent, model.contrast), [model.accent, model.contrast]);
  const emergencyContacts = model.contacts.filter(x => x.kind === 'contact');
  const trustedDrivers = model.contacts.filter(x => x.kind === 'driver');

  function notice(title, body) { Alert.alert(title, body, [{ text: 'OK' }]); }
  function patch(changes) { setModel(v => ({ ...v, ...changes })); }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await loadData();
        if (alive) setModel(data);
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

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [tab, feature, !!model.trip]);
  function navigate(next) { setTab(next); setFeature(null); }
  function ride(trusted) { setRideType(trusted ? 'trusted' : 'other'); navigate('ride'); }
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (feature) { setFeature(null); return true; }
      if (tab !== 'home') { navigate('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [tab, feature]);

  async function execute(work) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try { await work(); }
    catch (e) { notice('Action unavailable', e?.message || 'Please try again.'); }
    finally { running.current = false; setBusy(false); }
  }

  // IMPORTANT: detection is foreground-only. Android does not guarantee JS sensor
  // callbacks while locked, asleep, or terminated. Do not claim otherwise.
  function cancelAlert() {
    alarmLocked.current = false;
    Vibration.cancel();
    setAlarm(null);
  }
  function armAlert(reason, drill = false) {
    if (alarmLocked.current || running.current) return;
    if (!drill && (!model.safety.enabled || !emergencyContacts.length)) return;
    alarmLocked.current = true;
    setAlarm({ reason, seconds: 15, drill });
    Vibration.vibrate([0, 200, 200, 250]);
  }
  detectRef.current = armAlert;
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
      if (state !== 'active') {
        // Do not silently dispatch when foreground controls are inaccessible.
        alarmLocked.current = false;
        setAlarm(null);
      }
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!hydrated || !model.safety.enabled || !appActive) return;
    let listening = true;
    let subscription = null;
    Accelerometer.isAvailableAsync().then(available => {
      if (!listening) return;
      setMotionAvailable(available);
      if (!available) return;
      Accelerometer.setUpdateInterval(70);
      const detector = createMotionDetector({
        onShake: () => { if (model.safety.shake) detectRef.current?.('Triple shake'); },
        onFall: () => { if (model.safety.fall) detectRef.current?.('Possible fall'); },
      });
      subscription = Accelerometer.addListener(sample => detector.feed(sample));
    }).catch(() => { if (listening) setMotionAvailable(false); });
    return () => { listening = false; subscription?.remove(); };
  }, [hydrated, model.safety.enabled, model.safety.shake, model.safety.fall, appActive]);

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
    execute(() => deliverAlert(pending.reason));
  }, [alarm]);

  async function deliverAlert(reason) {
    try {
      const result = await runEmergency({ contacts: emergencyContacts, automaticCall: model.safety.automaticCall, reason });
      const summary = `${result.submitted.length} SMS requests submitted to Android; ${result.failed.length} failed. ` +
        `Calling: ${result.call}. SMS carrier delivery and answered calls are NOT verified.`;
      patch({ safetyEvents: [{ at: new Date().toISOString(), reason, result: summary }, ...model.safetyEvents].slice(0, 15) });
      notice(result.failed.length ? 'Check alert failures' : 'Android accepted SOS requests', summary +
        (result.failed.length ? `\n${result.failed.join('\n')}` : '') +
        '\nCall emergency services yourself if you are in danger.');
    } catch (e) {
      notice('Automatic SOS failed', `${e.message}\nUse Call trusted contact or open the SMS composer below.`);
    }
  }
  async function enableAutomaticAlerts() {
    if (!emergencyContacts.length) {
      notice('Add a contact first', 'Save at least one consenting emergency contact in Profile.'); return;
    }
    if (!nativeReady()) {
      notice('Tisvike APK required', 'Expo Go cannot perform direct SMS or calling. Install our Android development build first.'); return;
    }
    Alert.alert('Enable automatic SOS?',
      'When the app is OPEN, a triple shake or possible fall can send paid SMS messages to all saved emergency contacts after a 15-second countdown. False alarms are possible. This is not a medical fall detector.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Enable', onPress: () => execute(async () => {
          const status = await requestSafetyPermissions({ calls: model.safety.automaticCall });
          if (!status.granted) { notice('Not enabled', status.reason); return; }
          patch({ safety: { ...model.safety, enabled: true, automaticCall: model.safety.automaticCall && status.callGranted } });
          notice('Foreground monitoring enabled', 'Keep Tisvike visible. The screen-lock/background case is NOT monitored. Test with a consenting contact.');
        }) },
      ]);
  }
  function changeSafety(field, value) {
    if (field === 'enabled' && value === true) { enableAutomaticAlerts(); return; }
    if (field === 'enabled' && !value) { cancelAlert(); }
    if (field === 'automaticCall' && value) {
      Alert.alert('Automatic call after alert?', 'Tisvike will try calling your FIRST emergency contact after a motion-triggered SMS. This may interrupt the app.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Allow', onPress: () => execute(async () => {
          const granted = await requestSafetyPermissions({ calls: true });
          if (!granted.callGranted) { notice('Permission not granted', 'Automatic calls remain off.'); return; }
          patch({ safety: { ...model.safety, automaticCall: true } });
        }) },
      ]); return;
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

  async function prepareSOS() {
    if (!emergencyContacts.length) { notice('Add an emergency contact', 'Open Profile and save an emergency contact first.'); return; }
    Alert.alert('Send SOS now?', 'Send real SMS messages to all saved emergency contacts. Normal SMS charges may apply.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send', style: 'destructive', onPress: () => execute(async () => {
        if (nativeReady()) {
          const perm = await requestSafetyPermissions({ calls: false });
          if (perm.granted) { await deliverAlert('Manual SOS'); return; }
          notice('Direct SMS unavailable', perm.reason + '\nOpening your SMS app instead.');
        }
        await fallbackSms(emergencyContacts, 'Manual SOS');
        notice('SMS composer opened', 'You must press Send. No delivery has been verified.');
      }) },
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

  function startTrip({ destination, driver }) {
    if (model.trip) { notice('Journey already active', 'End the current journey before starting another.'); return; }
    patch({ trip: { destination, startedAt: new Date().toISOString(), mode: rideType, driverName: driver?.name || '' } });
    notice('Journey started', 'Tisvike saved this journey locally. No driver has been booked or notified, and there is no background tracking.');
  }
  function endTrip() {
    Alert.alert('End journey?', 'This ends your local journey log. No contacts will be automatically notified.', [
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

  if (loadError) return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#FFFFFF' }}>
      <Label color="#CF2738" size={24} weight="900">Could not load saved data</Label>
      <Label color="#17243A" size={15} style={{ marginTop: 12, lineHeight: 23 }}>{loadError}</Label>
      <Label color="#66748A" size={13} style={{ marginTop: 16 }}>Saved data has NOT been overwritten. Restart the app and inspect its local storage before making changes.</Label>
    </View>
  );
  if (!hydrated) return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F5F7FB' }}>
      <ActivityIndicator size="large" color="#1556D5" />
      <Label color="#17243A" size={18} weight="800" style={{ marginTop: 18 }}>Loading Tisvike...</Label>
    </View>
  );

  let screen;
  if (tab === 'home') {
    screen = <Home c={c} trip={model.trip} onRide={() => ride(false)} onTrusted={() => ride(true)}
      onSOS={() => navigate('sos')} onContacts={() => navigate('profile')} onCheckIn={checkIn} />;
  } else if (tab === 'ride') {
    screen = <Ride c={c} trip={model.trip} homeAddress={model.homeAddress} drivers={trustedDrivers}
      rideType={rideType} setRideType={setRideType} onStart={startTrip} onEnd={endTrip}
      onCall={call} onSms={sms} onFind={() => execute(findNearbyTransport)}
      onDirections={destination => execute(() => openDirections(destination))}
      onCheckLocation={getGps} location={position} onShare={shareJourney}
      onSafe={checkIn} onSOS={() => navigate('sos')} onProfile={() => navigate('profile')} notice={notice} />;
  } else if (tab === 'sos') {
    screen = <SOS c={c} contacts={emergencyContacts} emergencyNumber={model.emergencyNumber}
      onCall={call} onSOS={prepareSOS} onShare={shareLocation} onContacts={() => navigate('profile')}
      notice={notice} busy={busy} safety={model.safety} appActive={appActive}
      motionAvailable={motionAvailable} nativeAvailable={nativeReady()}
      onTest={() => armAlert('Test alarm', true)} onCancel={cancelAlert} />;
  } else if (feature) {
    screen = <Feature type={feature} c={c} goBack={() => setFeature(null)} onHelp={() => navigate('sos')} />;
  } else {
    screen = <Profile c={c} model={model} patch={patch} onFeature={setFeature} notice={notice}
      onCall={call} onChangeSafety={changeSafety} nativeAvailable={nativeReady()} appActive={appActive} motionAvailable={motionAvailable} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <StatusBar barStyle="dark-content" backgroundColor={c.canvas} />
      <View style={[styles.appTop, { paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 18) + 9 : 55, borderBottomColor: c.border, backgroundColor: c.canvas }]}>
        <View style={styles.topInside}>
          <Brand c={c} onPress={() => navigate('home')} />
          <View style={{ alignItems: 'flex-end' }}>
            <Label color={model.safety.enabled ? c.red : c.blue} size={11} weight="900">{model.safety.enabled && appActive && motionAvailable ? "SOS MONITOR ON" : "SAFETY TOOLS"}</Label>
            <Label color={c.muted} size={10}>{busy ? 'Working...' : model.safety.enabled ? 'Foreground only' : 'No dispatch service'}</Label>
          </View>
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 30, paddingTop: 20, paddingHorizontal: 18, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
          {screen}
        </ScrollView>
        <View style={{ alignSelf: 'center', width: '100%', maxWidth: 500 }}>
          <BottomNav c={c} active={tab} onSelect={navigate} />
        </View>
      </KeyboardAvoidingView>
      <Modal visible={!!alarm} transparent animationType="fade" onRequestClose={cancelAlert}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 22, backgroundColor: '#112039DD' }}>
          <View style={{ borderRadius: 26, backgroundColor: '#FFFFFF', padding: 24, alignItems: 'center' }}>
            <Label size={15} color={c.red} weight="900">{alarm?.drill ? 'TEST — NO MESSAGES' : 'AUTOMATIC SOS PENDING'}</Label>
            <Label size={27} color={c.ink} weight="900" style={{ marginTop: 12, textAlign: 'center' }}>{alarm?.reason || 'Safety alert'}</Label>
            <Label size={68} color={c.red} weight="900" style={{ marginTop: 10 }}>{alarm?.seconds ?? 15}</Label>
            <Label size={14} color={c.muted} style={{ textAlign: 'center', marginBottom: 18, lineHeight: 21 }}>
              {alarm?.drill ? 'Testing countdown only. No messages or calls.' : 'Possible false alert? Cancel now. Otherwise Tisvike will request SMS sends and optionally call your trusted contact.'}
            </Label>
            <View style={{ width: '100%' }}>
              <Action c={c} tone="blue" height={86} title="I am OK — CANCEL" onPress={cancelAlert} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  appTop: { borderBottomWidth: 1, paddingBottom: 13, paddingHorizontal: 18 },
  topInside: { alignSelf: 'center', width: '100%', maxWidth: 464, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
