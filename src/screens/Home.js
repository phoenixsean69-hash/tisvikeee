import React from 'react';
import { View, Pressable } from 'react-native';
import { Label, Action, Card, SectionLabel } from '../components/UI';

export default function Home({ c, trip, onRide, onSOS, onTrusted, onContacts, onCheckIn }) {
  return (
    <View>
      <View style={{ backgroundColor: c.blueSoft, borderRadius: 22, padding: 23, marginBottom: 22, minHeight: 155, justifyContent: 'center', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -42, top: -57, width: 168, height: 168, borderWidth: 21, borderColor: '#C8DEFF', borderRadius: 100 }} />
        <Label size={12} color={c.blue} weight="900" style={{ letterSpacing: 1.3, marginBottom: 12 }}>YOUR SAFE WAY HOME</Label>
        <Label size={34} color={c.ink} weight="900" style={{ lineHeight: 39, letterSpacing: -1.2 }}>Home safe.{'\n'}That's the plan.</Label>
      </View>
      <Action title="Get me home" hint="Arrange a safe way back" tone="blue" c={c} height={96} badge=">" onPress={onRide} />
      <Action title="Help now" hint="Call or message someone" tone="red" c={c} height={96} badge="!" onPress={onSOS} />
      <Action title="Trusted driver" tone="orange" c={c} height={74} badge=">" onPress={onTrusted} />
      {trip ? (
        <Card c={c} bg={c.orangeSoft} style={{ marginTop: 10, borderColor: c.orange }}>
          <Label color={c.ink} size={17} weight="900">Journey in progress</Label>
          <Label color={c.muted} size={14} style={{ marginTop: 5 }}>To {trip.destination}</Label>
          <View style={{ marginTop: 12 }}><Action c={c} tone="blue" title="Open journey" height={59} style={{ marginBottom: 0 }} onPress={onRide} /></View>
        </Card>
      ) : null}
      <SectionLabel title="Quick access" c={c} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable onPress={onContacts} accessibilityRole="button" accessibilityLabel="Contacts"
          style={({ pressed }) => ({ flex: 1, backgroundColor: c.white, borderColor: c.border, borderWidth: 1.2, borderRadius: 15, minHeight: 70, padding: 14, justifyContent: 'center', opacity: pressed ? .7 : 1 })}>
          <Label size={17} color={c.ink} weight="800">Contacts</Label>
          <Label size={12} color={c.muted} style={{ marginTop: 3 }}>Your trusted people</Label>
        </Pressable>
        <Pressable onPress={onCheckIn} accessibilityRole="button" accessibilityLabel="Check in"
          style={({ pressed }) => ({ flex: 1, backgroundColor: c.white, borderColor: c.border, borderWidth: 1.2, borderRadius: 15, minHeight: 70, padding: 14, justifyContent: 'center', opacity: pressed ? .7 : 1 })}>
          <Label size={17} color={c.ink} weight="800">I'm safe</Label>
          <Label size={12} color={c.muted} style={{ marginTop: 3 }}>Save + text update</Label>
        </Pressable>
      </View>
      <Label color={c.muted} size={11} style={{ textAlign: 'center', marginTop: 18, lineHeight: 17 }}>
        Calls and messages use your phone. No automatic SOS or ride dispatch.
      </Label>
    </View>
  );
}
