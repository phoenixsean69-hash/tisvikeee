import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, ScrollView, StatusBar, Platform, KeyboardAvoidingView,
  StyleSheet, BackHandler, Alert, ActivityIndicator,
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

export default function App() {
  const [model, setModel] = useState(EMPTY_DATA);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState('home');
  const [feature, setFeature] = useState(null);
  const [rideType, setRideType] = useState('trusted');
  const [position, setPosition] = useState(null); // Only retained in RAM, never persisted.
  const [busy, setBusy] = useState(false);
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
    if (!emergencyContacts.length) { notice('Add an emergency contact', 'Open Profile, add a contact, then try again. You can still use the phone dialer.'); return; }
    await execute(async () => {
      let loc = null;
      try { loc = await currentPosition({ quick: true }); if (loc) setPosition(loc); }
      catch (_) { /* Continue without GPS. An emergency message must not depend on permission. */ }
      const text = composeSafetyText('I need urgent help. Please call me or come to me.', loc);
      const result = await openSms(emergencyContacts.map(x => x.phone), text);
      notice(result?.result === 'cancelled' ? 'SOS message cancelled' : 'SMS composer closed',
        'Review your Messages app. Tisvike does not send automatically or confirm delivery. Call emergency services directly when needed.');
    });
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
      notice={notice} busy={busy} />;
  } else if (feature) {
    screen = <Feature type={feature} c={c} goBack={() => setFeature(null)} onHelp={() => navigate('sos')} />;
  } else {
    screen = <Profile c={c} model={model} patch={patch} onFeature={setFeature} notice={notice}
      onCall={call} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <StatusBar barStyle="dark-content" backgroundColor={c.canvas} />
      <View style={[styles.appTop, { paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 18) + 9 : 55, borderBottomColor: c.border, backgroundColor: c.canvas }]}>
        <View style={styles.topInside}>
          <Brand c={c} onPress={() => navigate('home')} />
          <View style={{ alignItems: 'flex-end' }}>
            <Label color={c.blue} size={11} weight="900">LOCAL TOOLS</Label>
            <Label color={c.muted} size={10}>{busy ? 'Working...' : 'No dispatch service'}</Label>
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
    </View>
  );
}

const styles = StyleSheet.create({
  appTop: { borderBottomWidth: 1, paddingBottom: 13, paddingHorizontal: 18 },
  topInside: { alignSelf: 'center', width: '100%', maxWidth: 464, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
