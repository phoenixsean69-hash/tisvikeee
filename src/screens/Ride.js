import React, { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Label, ScreenHeading, Action, Card, SectionLabel, Choice, Field, MiniButton } from '../components/UI';

function Pair({ c, label, value }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, gap: 14 }}>
    <Label color={c.muted} size={13}>{label}</Label>
    <Label color={c.ink} weight="800" size={15} style={{ flex: 1, textAlign: 'right' }}>{value}</Label>
  </View>;
}

export default function Ride({ c, trip, homeAddress, drivers, rideType, setRideType, onStart, onEnd,
  onCall, onSms, onFind, onDirections, onCheckLocation, location, onShare, onSafe, onSOS,
  onProfile, notice }) {
  const [destination, setDestination] = useState(homeAddress || '');
  const [driverId, setDriverId] = useState('');
  useEffect(() => { if (homeAddress && !destination) setDestination(homeAddress); }, [homeAddress]);
  useEffect(() => { if (drivers.length && !drivers.find(x => x.id === driverId)) setDriverId(drivers[0].id); }, [drivers, driverId]);
  const driver = drivers.find(x => x.id === driverId);

  if (trip) return (
    <View>
      <ScreenHeading c={c} eyebrow="JOURNEY LOG" title="Journey in progress" subtitle="Check in or ask for help at any time." />
      <Card c={c} bg={c.blueSoft} style={{ marginBottom: 15 }}>
        <Label color={c.muted} weight="800" size={12}>GOING TO</Label>
        <Label color={c.ink} weight="900" size={26} style={{ marginTop: 8 }}>{trip.destination}</Label>
        <Label color={c.muted} size={13} style={{ marginTop: 11 }}>Started {new Date(trip.startedAt).toLocaleString()}</Label>
        {trip.driverName ? <Label color={c.ink} size={14} style={{ marginTop: 8 }}>Driver you selected: {trip.driverName}</Label> : null}
      </Card>
      <Action c={c} title="I'm safe" hint="Save check-in; open SMS to notify" tone="blue" height={88} badge="✓" onPress={onSafe} />
      <Action c={c} title="Need help" hint="Open emergency options" tone="red" height={88} badge="!" onPress={onSOS} />
      <Action c={c} title="Share my location" hint="One-time GPS snapshot, not live" tone="orange" onPress={onShare} />
      <Action c={c} title="Open directions" tone="outline" height={60} onPress={() => onDirections(trip.destination)} />
      <View style={{ alignItems: 'center', marginTop: 12 }}><MiniButton c={c} label="End journey" onPress={onEnd} /></View>
      <Label color={c.muted} size={12} style={{ textAlign: 'center', marginTop: 20, lineHeight: 18 }}>
        This is a local journey record. No driver location or background tracking is available.
      </Label>
    </View>
  );

  return (
    <View>
      <ScreenHeading eyebrow="GET HOME SAFELY" title="Plan your way home" subtitle="Use a sober driver or arrange a ride." c={c} />
      <SectionLabel c={c} title="Where are you going?" />
      <Field c={c} label="Destination" value={destination} onChangeText={setDestination} placeholder="Home address or destination" />
      {!destination && !homeAddress ? <Label color={c.muted} size={12} style={{ marginBottom: 10 }}>Save your home address in Profile for faster use.</Label> : null}
      <Card c={c} style={{ marginBottom: 10 }}>
        <Pair c={c} label="Pickup" value={location ? 'Location available now' : 'Not checked'} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
          <MiniButton c={c} label="Use my location" onPress={onCheckLocation} />
          <MiniButton c={c} label="Open route" onPress={() => onDirections(destination)} />
        </View>
      </Card>
      <SectionLabel c={c} title="How will you get there?" />
      <Choice c={c} title="Trusted driver" description="Someone you know and contact yourself" tone="orange"
        selected={rideType === 'trusted'} onPress={() => setRideType('trusted')} />
      <Choice c={c} title="Find transport" description="Browse nearby services in Maps" selected={rideType === 'other'}
        onPress={() => setRideType('other')} />

      {rideType === 'trusted' ? (
        <View>
          <SectionLabel c={c} title="Who can drive?" />
          {!drivers.length ? (
            <Card c={c}>
              <Label color={c.ink} size={17} weight="800">No trusted driver saved</Label>
              <Label color={c.muted} size={13} style={{ marginTop: 8 }}>Add someone you know in Profile. Tisvike does not verify sobriety or identity.</Label>
              <View style={{ marginTop: 15 }}><Action c={c} tone="blue" title="Add driver" height={61} style={{ marginBottom: 0 }} onPress={onProfile} /></View>
            </Card>
          ) : (
            <View>
              {drivers.map(x => <Choice key={x.id} c={c} title={x.name} description={x.phone}
                tone="orange" selected={x.id === driverId} onPress={() => setDriverId(x.id)} />)}
              <Action c={c} tone="blue" title={`Call ${driver?.name || 'driver'}`} height={70}
                onPress={() => onCall(driver?.phone)} />
              <Action c={c} tone="outline" title="Text a ride request" height={61} onPress={() => {
                if (!destination.trim()) { notice('Destination missing', 'Enter where you need to go first.'); return; }
                if (!driver) { notice('Choose a driver', 'Select a trusted driver first.'); return; }
                onSms([driver.phone], `Hi ${driver.name}, could you please give me a sober ride to ${destination.trim()}? Please confirm directly. - Tisvike`);
              }} />
            </View>
          )}
        </View>
      ) : (
        <View style={{ marginTop: 13 }}>
          <Action c={c} tone="blue" title="Find nearby transport" height={76} onPress={onFind} />
          <Label color={c.muted} size={12}>Opens Maps. Tisvike does not reserve or guarantee a ride.</Label>
        </View>
      )}
      <SectionLabel c={c} title="Once you're on your way" />
      <Action c={c} title="Start my journey" hint="Only after you have arranged transport" tone="orange" height={86}
        onPress={() => {
          if (destination.trim().length < 3) { notice('Enter destination', 'Add a destination of at least 3 characters.'); return; }
          if (rideType === 'trusted' && !driver) { notice('Choose a driver', 'Add and select a trusted driver first.'); return; }
          onStart({ destination: destination.trim(), driver: rideType === 'trusted' ? driver : null });
        }} />
      <Label color={c.muted} size={12} style={{ marginTop: 8, lineHeight: 19 }}>
        Starting a journey does not book a driver or send any messages.
      </Label>
    </View>
  );
}
