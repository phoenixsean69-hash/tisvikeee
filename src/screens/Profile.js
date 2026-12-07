import { requireOptionalNativeModule } from 'expo-modules-core';
import React, { useState } from 'react';
import { View, Pressable, Alert , Linking } from 'react-native';
import { Label, Action, Card, ScreenHeading, SectionLabel, Field, MiniButton, SettingSwitch, ToolRow } from '../components/UI';
import { normalizePhone, normalizeDialNumber } from '../data/store';
import PlacePicker from './PlacePicker';

// TISVIKE_BACKGROUND_VOLUME_UP_V1
function BackgroundVolumeShortcut({c}) {
  const native = requireOptionalNativeModule('TisvikeSafety');
  const [enabled,setEnabled] = useState(()=>{try { return typeof native?.backgroundVolumeUpEnabled === 'function' ? native.backgroundVolumeUpEnabled() : null; } catch (_) { return null; }});
  function save(value) {
    try { setEnabled(native.setBackgroundVolumeUpEnabled(value) === true); }
    catch (e) { Alert.alert('Shortcut setting unavailable',e.message || 'Open Tisvike again.'); }
  }
  function toggle(value) {
    if (!value) { save(false); return; }
    Alert.alert('Allow shortcut in other apps?','While a native safety monitor is active, the optional Tisvike Accessibility service can observe Volume UP holds even when another app is open. It does not read screens, collect typed text or save key history. Normal volume controls stay available. This setting can be disabled at any time.',[{text:'Cancel',style:'cancel'},{text:'Allow',onPress:()=>save(true)}]);
  }
  return <Card c={c} style={{marginTop:10}}>
    <Label color={c.ink} size={16} weight="900">Background Volume UP shortcut</Label>
    <Label color={c.muted} size={13} style={{marginVertical:8}}>Optional. Works in other apps when the native monitor and Tisvike Accessibility shortcut are active and Android delivers the key events. hold Volume UP until it vibrates, then shake within 20 seconds. Test before relying on it.</Label>
    {enabled===null ? <Label color={c.orange} size={13}>Install the updated Android APK to enable this option.</Label> : <SettingSwitch c={c} title="Allow arming in other apps" description="Keep safety monitoring active" value={enabled} onValueChange={toggle}/>}
  </Card>;
}

function Person({ c, item, onDelete, onCall }) {
  return <Card c={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 9, paddingVertical: 13 }}>
    <View style={{ width: 42, height: 42, backgroundColor: c.blueSoft, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
      <Label color={c.blue} size={17} weight="900">{item.name.charAt(0).toUpperCase()}</Label>
    </View>
    <View style={{ flex: 1 }}>
      <Label color={c.ink} size={16} weight="900">{item.name}</Label>
      <Label color={c.muted} size={13} style={{ marginTop: 3 }}>{item.phone}</Label>
    </View>
    <MiniButton c={c} label="Call" onPress={() => onCall(item.phone)} />
    <MiniButton c={c} danger label="X" onPress={() => onDelete(item)} />
  </Card>;
}

export default function Profile({ c, registeredPeople, model, patch, onChangeContacts, onFeature, notice, onCall, onChangeSafety, nativeAvailable, appActive, motionAvailable, motionStats, nativeDetails, onGetGPS, onLockMonitor, lockStatus }) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState('contact');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [placePickerOpen, setPlacePickerOpen] = useState(false);
  const [emergencyDraft, setEmergencyDraft] = useState(model.emergencyNumber);
  const emergencyContacts = model.contacts.filter(x => x.kind === 'contact');
  const drivers = model.contacts.filter(x => x.kind === 'driver');

  async function addContact() {
    const cleanPhone = normalizePhone(phone);
    if (name.trim().length < 2 || !cleanPhone) {
      notice('Check details', 'Enter a name and a phone number with 7-15 digits. Include the country code when possible.'); return;
    }
    if (model.contacts.length >= 12) { notice('Contact limit', 'You can save up to 12 people.'); return; }
    if (model.contacts.some(x => x.phone === cleanPhone)) { notice('Number already saved', 'That phone number is already in your contacts.'); return; }
    const contact = { id: `${Date.now()}-${Math.random().toString(36).slice(2,7)}`, name: name.trim(), phone: cleanPhone, kind };
    if (!(await onChangeContacts([...model.contacts, contact]))) return;
    setName(''); setPhone(''); setAdding(false);
    notice('Saved on this device', 'The contact will remain available after restarting Tisvike. It has not been uploaded or verified.');
  }
  function deleteContact(item) {
    Alert.alert('Remove contact?', `Remove ${item.name} from this device?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => onChangeContacts(model.contacts.filter(x => x.id !== item.id)) },
    ]);
  }
  function saveAddresses() {
    if (emergencyDraft.trim() && !normalizeDialNumber(emergencyDraft)) { notice('Check emergency number', 'Enter the verified local emergency number using 2-15 digits, or leave it blank.'); return; }
    patch({ emergencyNumber: emergencyDraft.trim() ? normalizeDialNumber(emergencyDraft) : '' });
    notice('Saved locally', 'Your emergency number is saved on this device.');
  }
  return (
    <View>
      <ScreenHeading c={c} eyebrow="PERSONAL SAFETY" title="Privacy & Trust" subtitle="Manage your people, destinations and safety settings." />
      <ToolRow c={c} icon="grid" title="All safety tools" description="Motion, SMS, navigation and reminders" onPress={()=>onFeature('tools')}/>
      <ToolRow c={c} icon="shield" title="Privacy & limitations" description="What the app can and cannot do" onPress={()=>onFeature('privacy')}/>
      <SectionLabel c={c} title="Emergency contacts" right={`${emergencyContacts.length} saved`} />
      {!emergencyContacts.length && <Card c={c}><Label color={c.muted} size={14}>Add a person you trust. The SOS message will be addressed to these contacts.</Label></Card>}
      {emergencyContacts.map(item => <Person key={item.id} item={item} c={c} onDelete={deleteContact} onCall={onCall} />)}
      <SectionLabel c={c} title="Trusted drivers" right={`${drivers.length} saved`} />
      {!drivers.length && <Card c={c}><Label color={c.muted} size={14}>Add a sober driver you know. Tisvike cannot verify their sobriety.</Label></Card>}
      {drivers.map(item => <Person key={item.id} item={item} c={c} onDelete={deleteContact} onCall={onCall} />)}
      {/* TISVIKE_PROFILE_TRUSTED_CONTACTS_V1 */}
      {registeredPeople}
      {adding ? <Card c={c} style={{ marginTop: 15 }}>
        <Label color={c.ink} weight="900" size={18} style={{ marginBottom: 12 }}>New person</Label>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 13 }}>
          <MiniButton c={c} label={kind === 'contact' ? 'OK  Contact' : 'Contact'} onPress={() => setKind('contact')} />
          <MiniButton c={c} label={kind === 'driver' ? 'OK  Driver' : 'Driver'} onPress={() => setKind('driver')} />
        </View>
        <Field c={c} label="Name" value={name} onChangeText={setName} placeholder="Full name" />
        <Field c={c} label="Mobile number" value={phone} onChangeText={setPhone} placeholder="e.g. +263..." keyboardType="phone-pad" />
        <Action c={c} title="Save person" height={63} tone="blue" onPress={addContact} />
        <MiniButton c={c} label="Cancel" onPress={() => setAdding(false)} />
      </Card> : <View style={{ marginTop: 16 }}><Action c={c} title="Add person" tone="blue" height={65} onPress={() => setAdding(true)} /></View>}

      <SectionLabel c={c} title="Saved destinations" right={`${model.places?.length || 0} saved`} />
      <Card c={c} bg={c.blueSoft}>
        <Label color={c.ink} size={15} weight="900">Set these up before going out</Label>
        <Label color={c.muted} size={13} style={{marginTop:6}}>Pin Home, Campus or anywhere safe. Later, just tap the label on the Ride screen.</Label>
      </Card>
      {(model.places || []).map(p => <Card c={c} key={p.id} style={{flexDirection:'row',alignItems:'center',marginTop:10,gap:12}}>
        <View style={{flex:1}}><Label color={c.ink} size={19} weight="900">{p.label}</Label>
          <Label color={c.muted} size={12} style={{marginTop:4}}>{p.lat.toFixed(5)}, {p.lon.toFixed(5)}</Label></View>
        <MiniButton c={c} danger label="Remove" onPress={()=>Alert.alert('Remove saved place?',`Delete ${p.label}?`,[
          {text:'Cancel',style:'cancel'}, {text:'Remove',style:'destructive',onPress:()=>patch({places:model.places.filter(x=>x.id!==p.id)})}
        ])}/>
      </Card>)}
      <View style={{marginTop:13}}><Action c={c} title="Pin a destination on map" tone="orange" height={73} onPress={()=>{
        if ((model.places||[]).length >= 8) { notice('Location limit','Remove an old saved place first.'); return; }
        setPlacePickerOpen(true);
      }}/></View>
      {model.homeAddress && !model.places?.length ? <Label color={c.red} size={12}>Your old text home address is not a map pin. Please set a precise Home location.</Label> : null}
      <PlacePicker c={c} visible={placePickerOpen} onClose={()=>setPlacePickerOpen(false)} onGps={onGetGPS} searchPlaces={model.places||[]}
        onSave={p=>patch({places:[...(model.places||[]),p]})}/>
      <SectionLabel c={c} title="Emergency number" />
      <Card c={c}>
        <Field c={c} label="Local emergency number (optional)" value={emergencyDraft} onChangeText={setEmergencyDraft} placeholder="Verify correct local number" keyboardType="phone-pad" />
        <Action c={c} title="Save emergency number" tone="outline" height={60} onPress={saveAddresses}/>
      </Card>
      <SectionLabel c={c} title="Automatic safety alerts" />
      <Card c={c} bg={c.orangeSoft}>
        <Label color={c.ink} size={15} weight="900">Lock-screen monitoring is experimental</Label>
        <Label color={c.muted} size={13} style={{ marginTop: 7, lineHeight: 20 }}>
          When armed, Android uses a persistent safety notification while the screen is locked. An armed shake or possible fall triggers a 15-second voice check with an I AM OK notification action. SMS is attempted first, followed by calling. False alarms or missed falls are possible.
        </Label>
        <Label color={c.red} size={12} weight="800" style={{ marginTop: 8 }}>Requires explicit arming while unlocked. Not guaranteed if Android stops or force-closes the service. Battery usage may increase.</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 8 }}>Native SMS module: {nativeAvailable ? 'loaded' : 'NOT LINKED in installed APK'}</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 3 }}>Phone motion sensor: {motionAvailable === null ? 'checking...' : motionAvailable ? 'available' : 'not available'}</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 3 }}>Sensor readings: {motionStats?.samples ? `${motionStats.samples} samples; latest ${motionStats.g} g` : 'no samples yet (turn on Motion test below)'}</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 3 }}>{nativeDetails}</Label>
      </Card>
      <Card c={c} style={{marginTop:10}} bg={lockStatus?.active?c.greenSoft:c.white}>
        <Label color={c.ink} size={17} weight="900">Lock-screen monitor: {lockStatus?.active?(lockStatus.testOnly?'TEST ACTIVE':'LIVE ACTIVE'):'OFF'}</Label>
        <Label color={c.muted} size={12} style={{marginTop:6}}>{lockStatus?.active?'Monitoring uses a persistent Android notification. Lock the phone to test.':'Only starts after your permission and confirmation. Does not start automatically after reboot.'}</Label>
        {lockStatus?.testOnly && lockStatus?.voiceTranscript?<Label color={c.ink} size={14} style={{marginTop:7}}>Heard: {lockStatus.voiceTranscript}</Label>:null}
        {lockStatus?.lastEvent?<Label color={c.muted} size={12} style={{marginTop:7}}>Last native event: {lockStatus.lastEvent}</Label>:null}
        <View style={{marginTop:13}}>
          {lockStatus?.active ? <Action c={c} title="Stop lock-screen monitoring" tone="outline" height={69} onPress={()=>onLockMonitor('stop')}/> : <>
            <Action c={c} title="Test with screen locked (NO SMS)" tone="blue" height={77} onPress={()=>onLockMonitor('test')}/>
            <Action c={c} title="Start REAL safety monitor" tone="outline" height={77} onPress={()=>onLockMonitor('real')}/>
          </>}
        </View>
      </Card>
      <Card c={c} style={{ marginTop: 10 }}>
        <SettingSwitch c={c} title="Motion test only - no SMS or calls" description="Try your voice check without contacting anyone" value={model.safety.testMotion} onValueChange={v => onChangeSafety('testMotion', v)} />
        <SettingSwitch c={c} title="Enable automatic SOS" description="Native monitoring; opt in to calls and/or texts after the voice check" value={!!(lockStatus?.active&&!lockStatus?.testOnly)} onValueChange={v => onChangeSafety('enabled', v)} />
        {/* SAFETY_VOICE_CHECK_V1 */}
        <SettingSwitch c={c} title="Voice response to safety check" description="Experimental offline transcription. Say I am OK after the prompt. Test using the lock-screen monitor first." value={model.safety.voiceCheck===true} onValueChange={v=>onChangeSafety('voiceCheck',v)} />
        <SettingSwitch c={c} title="Triple-shake detection" description="hold Volume UP until it vibrates, then shake three times within the 20-second arming window." value={model.safety.shake} onValueChange={v => onChangeSafety('shake', v)} />
        <SettingSwitch c={c} title="Gentle shake sensitivity" description="Lower motion threshold; may trigger from daily activity" value={model.safety.shakeSensitivity !== 'standard'} onValueChange={v => onChangeSafety('shakeSensitivity', v ? 'gentle' : 'standard')} />
        <SettingSwitch c={c} title="Possible fall detection" description="Free fall, impact and stillness heuristic" value={model.safety.fall} onValueChange={v => onChangeSafety('fall', v)} />
        <SettingSwitch c={c} title="Automatic SMS after no response" description="Send real SMS to contacts after the voice check" value={model.safety.automaticSms} onValueChange={v => onChangeSafety('automaticSms', v)} />
        <SettingSwitch c={c} title="Call first contact if no response" description="Automatic phone call after 15 seconds; independent of SMS" value={model.safety.automaticCall} onValueChange={v => onChangeSafety('automaticCall', v)} />
      </Card>
      {/* TISVIKE_LOCKED_VOLUME_UP_V1 */}
      <Card c={c} style={{marginTop:10}}>
        <Label color={c.ink} size={16} weight="900">Locked Volume UP shortcut</Label>
        <Label color={c.muted} size={13} style={{marginVertical:8}}>Optional. After starting the native monitor, hold Volume UP until it vibrates while locked, then shake within 20 seconds after the vibration. Some phones do not deliver keys while asleep. Test before relying on it.</Label>
        <Action c={c} title="Configure locked shortcut" tone="outline" onPress={()=>Alert.alert('Allow locked safety shortcut?','Android Accessibility lets Tisvike observe hardware key events. Tisvike uses only Volume UP holds to arm an active safety monitor while locked. No screen content, typed text or key history is collected or sent. Other keys and normal volume adjustment are untouched. This is optional. You can disable it in Android Settings at any time.',[{text:'Not now',style:'cancel'},{text:'Continue to Settings',onPress:()=>Linking.sendIntent('android.settings.ACCESSIBILITY_SETTINGS').catch(()=>Alert.alert('Open Android Settings','Search Accessibility and select Tisvike locked safety shortcut.'))}])}/>
      </Card>
      <BackgroundVolumeShortcut c={c}/>
      <SectionLabel c={c} title="Recent safety requests" right={`${model.safetyEvents.length}`} />
      {model.safetyEvents.length ? model.safetyEvents.slice(0, 3).map((event, idx) => (
        <Card c={c} key={`${event.at}-${idx}`} style={{ marginBottom: 8 }}>
          <Label color={c.ink} weight="900">{event.reason}</Label>
          <Label color={c.muted} size={12} style={{ marginTop: 4 }}>{new Date(event.at).toLocaleString()}</Label>
          <Label color={c.muted} size={12} style={{ marginTop: 6 }}>{event.result}</Label>
        </Card>
      )) : <Label color={c.muted} size={13}>No safety requests logged yet.</Label>}
      <SectionLabel c={c} title="Appearance" />
      <Card c={c}>
        <Label color={c.ink} size={15} weight="800">Blue / white / orange</Label>
        <Label color={c.muted} size={12} style={{marginTop:6,lineHeight:18}}>Tisvike light theme. Enable higher contrast for stronger borders and clearer secondary text.</Label>
        <SettingSwitch c={c} title="Higher contrast" description="Stronger borders, clearer text" value={model.contrast} onValueChange={value => patch({ contrast: value })} />
      </Card>
      <SectionLabel c={c} title="Guidance" />
      <Action c={c} title="Quick safety advice" tone="outline" onPress={() => onFeature('facts')} height={62} />
      <Action c={c} title="Find guidance" tone="outline" onPress={() => onFeature('assistant')} height={62} />
      <Card c={c} bg={c.orangeSoft} style={{ marginTop: 10 }}>
        <Label color={c.ink} weight="900" size={14}>Privacy & limitations</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 7, lineHeight: 19 }}>
          Your contacts and exact saved destination coordinates are stored unencrypted on this phone. GPS snapshots are not saved in the app database.
          Direct Android SMS and calling need a linked Android APK and permissions. A call attempt is not an answered call and SMS submission does not prove delivery. Lock-screen monitoring is only active while its Android foreground service survives; false positives and battery use are possible. Driver verification and booking are not connected.
        </Label>
      </Card>
    </View>
  );
}
