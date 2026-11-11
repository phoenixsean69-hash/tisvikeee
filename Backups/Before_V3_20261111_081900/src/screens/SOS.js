import React from 'react';
import { View } from 'react-native';
import { Label, Action, Card, ScreenHeading, SectionLabel, MiniButton } from '../components/UI';

export default function SOS({ c, contacts, emergencyNumber, onCall, onSOS, onShare, onContacts, notice, busy }) {
  const first = contacts[0];
  return (
    <View>
      <ScreenHeading eyebrow="SAFETY ACTIONS" title="Need help?" subtitle="Choose one clear next step." c={c} />
      <View style={{ backgroundColor: c.redSoft, borderWidth: 1, borderColor: '#F4BBC3', padding: 23, borderRadius: 21, marginBottom: 18, alignItems: 'center' }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.red, alignItems: 'center', justifyContent: 'center', marginBottom: 11 }}>
          <Label color={c.white} size={31} weight="900">!</Label>
        </View>
        <Label color={c.ink} size={25} weight="900">SOS</Label>
        <Label color={c.muted} size={13} style={{ textAlign: 'center', marginTop: 8, lineHeight: 19 }}>Opens an SMS for trusted contacts. You must send it yourself.</Label>
      </View>
      <Action c={c} tone="red" height={104} title="Text my contacts"
        hint="Opens your Messages app; you must press Send" badge="!" disabled={busy}
        onPress={onSOS} />
      <SectionLabel c={c} title="Other ways to get help" />
      <Action c={c} tone="blue" title="Call trusted contact" height={74} badge="→" onPress={() => {
        if (!first) { notice('No emergency contact', 'Add a trusted contact under Profile.'); return; }
        onCall(first.phone);
      }} />
      <Action c={c} tone="orange" title="Share my location" height={74} badge="→" disabled={busy} onPress={onShare} />
      {emergencyNumber ? (
        <Action c={c} tone="outline" title="Call emergency number" height={66} onPress={() => onCall(emergencyNumber)} />
      ) : (
        <Card c={c} bg={c.orangeSoft} style={{ marginTop: 5 }}>
          <Label color={c.ink} size={15} weight="900">Emergency number not set</Label>
          <Label color={c.muted} size={12} style={{ marginTop: 6 }}>Add the correct local emergency number in Profile. In an immediate emergency, use your phone's emergency dialer.</Label>
        </Card>
      )}
      <SectionLabel c={c} title="Trusted contact" />
      <Card c={c}>
        {first ? (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Label color={c.ink} size={18} weight="900">{first.name}</Label>
              <Label color={c.muted} size={13} style={{ marginTop: 4 }}>{first.phone}</Label>
            </View>
            <MiniButton c={c} label="Edit" onPress={onContacts} />
          </View>
        ) : (
          <View>
            <Label color={c.ink} size={16} weight="900">No contact yet</Label>
            <View style={{ marginTop: 10 }}><Action c={c} title="Add contact" tone="blue" height={61} style={{ marginBottom: 0 }} onPress={onContacts} /></View>
          </View>
        )}
      </Card>
      <Label color={c.muted} size={12} style={{ marginTop: 16, lineHeight: 18, textAlign: 'center' }}>
        Calls, SMS and location sharing require your confirmation. Nothing is sent automatically.
      </Label>
    </View>
  );
}
