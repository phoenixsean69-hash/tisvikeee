import React, { useState } from 'react';
import { View, Pressable, Alert } from 'react-native';
import { Label, Action, Card, ScreenHeading, SectionLabel, Field, MiniButton, SettingSwitch } from '../components/UI';
import { normalizePhone, normalizeDialNumber, validAddress } from '../data/store';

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
    <MiniButton c={c} danger label="×" onPress={() => onDelete(item)} />
  </Card>;
}

export default function Profile({ c, model, patch, onFeature, notice, onCall, onChangeSafety, nativeAvailable, appActive, motionAvailable }) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState('contact');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [homeDraft, setHomeDraft] = useState(model.homeAddress);
  const [emergencyDraft, setEmergencyDraft] = useState(model.emergencyNumber);
  const emergencyContacts = model.contacts.filter(x => x.kind === 'contact');
  const drivers = model.contacts.filter(x => x.kind === 'driver');

  function addContact() {
    const cleanPhone = normalizePhone(phone);
    if (name.trim().length < 2 || !cleanPhone) {
      notice('Check details', 'Enter a name and a phone number with 7–15 digits. Include the country code when possible.'); return;
    }
    if (model.contacts.length >= 12) { notice('Contact limit', 'You can save up to 12 people.'); return; }
    if (model.contacts.some(x => x.phone === cleanPhone)) { notice('Number already saved', 'That phone number is already in your contacts.'); return; }
    const contact = { id: `${Date.now()}-${Math.random().toString(36).slice(2,7)}`, name: name.trim(), phone: cleanPhone, kind };
    patch({ contacts: [...model.contacts, contact] });
    setName(''); setPhone(''); setAdding(false);
    notice('Saved on this device', 'The contact will remain available after restarting Tisvike. It has not been uploaded or verified.');
  }
  function deleteContact(item) {
    Alert.alert('Remove contact?', `Remove ${item.name} from this device?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => patch({ contacts: model.contacts.filter(x => x.id !== item.id) }) },
    ]);
  }
  function saveAddresses() {
    if (homeDraft.trim() && !validAddress(homeDraft)) { notice('Check address', 'Enter a home destination between 3 and 180 characters, or clear it.'); return; }
    if (emergencyDraft.trim() && !normalizeDialNumber(emergencyDraft)) { notice('Check emergency number', 'Enter the verified local emergency number using 2–15 digits, or leave it blank.'); return; }
    patch({ homeAddress: homeDraft.trim(), emergencyNumber: emergencyDraft.trim() ? normalizeDialNumber(emergencyDraft) : '' });
    notice('Saved locally', 'Your home destination and emergency number are saved on this device.');
  }
  return (
    <View>
      <ScreenHeading c={c} eyebrow="PERSONAL SAFETY" title="People & settings" subtitle="Set these up before you go out." />
      <SectionLabel c={c} title="Emergency contacts" right={`${emergencyContacts.length} saved`} />
      {!emergencyContacts.length && <Card c={c}><Label color={c.muted} size={14}>Add a person you trust. The SOS message will be addressed to these contacts.</Label></Card>}
      {emergencyContacts.map(item => <Person key={item.id} item={item} c={c} onDelete={deleteContact} onCall={onCall} />)}
      <SectionLabel c={c} title="Trusted drivers" right={`${drivers.length} saved`} />
      {!drivers.length && <Card c={c}><Label color={c.muted} size={14}>Add a sober driver you know. Tisvike cannot verify their sobriety.</Label></Card>}
      {drivers.map(item => <Person key={item.id} item={item} c={c} onDelete={deleteContact} onCall={onCall} />)}
      {adding ? <Card c={c} style={{ marginTop: 15 }}>
        <Label color={c.ink} weight="900" size={18} style={{ marginBottom: 12 }}>New person</Label>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 13 }}>
          <MiniButton c={c} label={kind === 'contact' ? '✓ Contact' : 'Contact'} onPress={() => setKind('contact')} />
          <MiniButton c={c} label={kind === 'driver' ? '✓ Driver' : 'Driver'} onPress={() => setKind('driver')} />
        </View>
        <Field c={c} label="Name" value={name} onChangeText={setName} placeholder="Full name" />
        <Field c={c} label="Mobile number" value={phone} onChangeText={setPhone} placeholder="e.g. +263..." keyboardType="phone-pad" />
        <Action c={c} title="Save person" height={63} tone="blue" onPress={addContact} />
        <MiniButton c={c} label="Cancel" onPress={() => setAdding(false)} />
      </Card> : <View style={{ marginTop: 16 }}><Action c={c} title="Add person" tone="blue" height={65} onPress={() => setAdding(true)} /></View>}

      <SectionLabel c={c} title="Home & emergency" />
      <Card c={c}>
        <Field c={c} label="Home destination" value={homeDraft} onChangeText={setHomeDraft} placeholder="Your street or town" />
        <Field c={c} label="Local emergency number (optional)" value={emergencyDraft} onChangeText={setEmergencyDraft} placeholder="Verify the correct number first" keyboardType="phone-pad" />
        <Action c={c} title="Save locations & number" tone="outline" height={62} style={{ marginBottom: 0 }} onPress={saveAddresses} />
      </Card>
      <SectionLabel c={c} title="Automatic safety alerts" />
      <Card c={c} bg={c.orangeSoft}>
        <Label color={c.ink} size={15} weight="900">Foreground only · experimental</Label>
        <Label color={c.muted} size={13} style={{ marginTop: 7, lineHeight: 20 }}>
          Shake 3 times or detect a possible fall, then show a 15-second CANCEL countdown. If not cancelled, attempt real SMS to your emergency contacts. A call to your first contact is optional. False alarms can occur.
        </Label>
        <Label color={c.red} size={12} weight="800" style={{ marginTop: 8 }}>Not active when the app is backgrounded, locked or terminated.</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 8 }}>Native module: {nativeAvailable ? 'installed' : 'missing — build custom Android APK'}</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 3 }}>Phone motion sensor: {motionAvailable ? 'available' : 'not available'}</Label>
      </Card>
      <Card c={c} style={{ marginTop: 10 }}>
        <SettingSwitch c={c} title="Enable motion SOS" description="Consent to automatic texts after countdown" value={model.safety.enabled} onValueChange={v => onChangeSafety('enabled', v)} />
        <SettingSwitch c={c} title="Triple-shake detection" description="Three hard shakes within four seconds" value={model.safety.shake} onValueChange={v => onChangeSafety('shake', v)} />
        <SettingSwitch c={c} title="Possible fall detection" description="Free fall, impact and stillness heuristic" value={model.safety.fall} onValueChange={v => onChangeSafety('fall', v)} />
        <SettingSwitch c={c} title="Call first contact too" description="Start a normal call after SMS attempts" value={model.safety.automaticCall} onValueChange={v => onChangeSafety('automaticCall', v)} />
      </Card>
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
        <View style={{ flexDirection: 'row', gap: 9, marginBottom: 13 }}>
          <Pressable onPress={() => patch({ accent: 'blue' })} accessibilityRole="radio" accessibilityState={{ checked: model.accent === 'blue' }}
            style={{ flex: 1, backgroundColor: c.blueSoft, borderColor: model.accent === 'blue' ? c.blue : c.border, borderWidth: 2, borderRadius: 12, padding: 15 }}>
            <Label color={c.blue} weight="900">{model.accent === 'blue' ? '✓ ' : ''}Blue</Label>
          </Pressable>
          <Pressable onPress={() => patch({ accent: 'orange' })} accessibilityRole="radio" accessibilityState={{ checked: model.accent === 'orange' }}
            style={{ flex: 1, backgroundColor: c.orangeSoft, borderColor: model.accent === 'orange' ? c.orange : c.border, borderWidth: 2, borderRadius: 12, padding: 15 }}>
            <Label color={c.orange} weight="900">{model.accent === 'orange' ? '✓ ' : ''}Orange</Label>
          </Pressable>
        </View>
        <SettingSwitch c={c} title="Higher contrast" description="Dark borders, clearer text" value={model.contrast} onValueChange={value => patch({ contrast: value })} />
      </Card>
      <SectionLabel c={c} title="Guidance" />
      <Action c={c} title="Quick safety advice" tone="outline" onPress={() => onFeature('facts')} height={62} />
      <Action c={c} title="Find guidance" tone="outline" onPress={() => onFeature('assistant')} height={62} />
      <Card c={c} bg={c.orangeSoft} style={{ marginTop: 10 }}>
        <Label color={c.ink} weight="900" size={14}>Privacy & limitations</Label>
        <Label color={c.muted} size={12} style={{ marginTop: 7, lineHeight: 19 }}>
          Your contacts and address are stored unencrypted on this phone. GPS snapshots are not saved in the app database.
          Direct Android SMS and calling require an installed Tisvike APK and permissions; SMS delivery is not verified. Foreground shake and fall heuristics are experimental. Background monitoring, driver verification and booking are not connected.
        </Label>
      </Card>
    </View>
  );
}
