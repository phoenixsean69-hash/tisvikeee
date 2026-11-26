import React, { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Label, ScreenHeading, Action, Card, SectionLabel, MiniButton } from '../components/UI';

function BigChoice({ c, active, title, subtitle, mark, onPress, tone = 'blue' }) {
  const color = tone === 'orange' ? c.orange : c.blue;
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
    style={({pressed})=>({ flexDirection:'row',alignItems:'center',gap:16,backgroundColor:active?color:c.white,
      borderColor:color,borderWidth:active?3:2,borderRadius:19,minHeight:83,padding:15,marginBottom:11,opacity:pressed?.8:1 })}>
    <View style={{width:49,height:49,borderRadius:15,backgroundColor:active?'#FFFFFF33':tone==='orange'?c.orangeSoft:c.blueSoft,alignItems:'center',justifyContent:'center'}}>
      <Label color={active?c.white:color} size={22} weight="900">{mark}</Label>
    </View>
    <View style={{flex:1}}><Label color={active?c.white:c.ink} weight="900" size={20}>{title}</Label>
      {subtitle?<Label color={active?c.white:c.muted} size={12} style={{marginTop:4}}>{subtitle}</Label>:null}</View>
    <Label color={active?c.white:color} size={24} weight="900">{active?'OK':'-'}</Label>
  </Pressable>;
}

export default function Ride({ c, trip, places, drivers, onRequest, onEnd, onCall, onDirections,
  onShare, onSafe, onSOS, onProfile, notice, onFind }) {
  const [placeId, setPlaceId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [transport, setTransport] = useState('trusted');
  const [sending, setSending] = useState(false);
  useEffect(() => { if (places.length && !places.find(p=>p.id===placeId)) setPlaceId(places[0].id); }, [places,placeId]);
  useEffect(() => { if (drivers.length && !drivers.find(d=>d.id===driverId)) setDriverId(drivers[0].id); }, [drivers,driverId]);
  const place = places.find(p=>p.id===placeId);
  const driver = drivers.find(d=>d.id===driverId);
  if (trip) return <View>
    <ScreenHeading c={c} eyebrow="YOUR JOURNEY" title="Going to" subtitle="Stay in a safe, well-lit place while waiting." />
    <Card c={c} bg={c.blueSoft} style={{marginBottom:16}}>
      <Label color={c.ink} weight="900" size={30}>{trip.destination}</Label>
      {trip.driverName?<Label color={c.muted} size={15} style={{marginTop:10}}>Driver asked: {trip.driverName}</Label>:null}
      <Label color={c.red} weight="800" size={13} style={{marginTop:10}}>Driver has NOT been confirmed by Tisvike.</Label>
    </Card>
    <Action c={c} tone="blue" title="I'm safe" height={89} onPress={onSafe} />
    <Action c={c} tone="red" title="Need help" height={89} onPress={onSOS} />
    <Action c={c} tone="orange" title="Share my location" height={68} onPress={onShare} />
    {trip.destLat!=null?<Action c={c} tone="outline" title="Open route to destination" height={59} onPress={()=>onDirections({lat:trip.destLat,lon:trip.destLon})}/>:null}
    <View style={{alignItems:'center',marginTop:14}}><MiniButton c={c} label="End journey" onPress={onEnd}/></View>
  </View>;
  return <View>
    <ScreenHeading c={c} eyebrow="GET HOME SAFELY" title="Where do you wanna go?" subtitle="Just tap. No typing needed." />
    <SectionLabel c={c} title="Choose your destination" />
    {places.length ? places.map((p,idx)=><BigChoice key={p.id} c={c} active={place?.id===p.id} title={p.label} mark={`${idx+1}`} subtitle="Saved location" onPress={()=>setPlaceId(p.id)} />)
    : <Card c={c} bg={c.orangeSoft}><Label color={c.ink} size={17} weight="800">No saved places yet</Label>
      <Label color={c.muted} size={13} style={{marginTop:7}}>Before going out, pin Home and your other safe destinations in Profile.</Label>
      <View style={{marginTop:15}}><Action c={c} title="Set up places" tone="blue" onPress={onProfile}/></View></Card>}
    <SectionLabel c={c} title="Who do you want to drive you?" />
    {drivers.length ? <>
      {drivers.map((d,i)=><BigChoice key={d.id} c={c} tone="orange" title={d.name} subtitle="Saved trusted driver" mark={d.name.trim().charAt(0).toUpperCase()} active={transport==='trusted'&&driverId===d.id} onPress={()=>{setTransport('trusted');setDriverId(d.id);}} />)}
    </> : <Card c={c} bg={c.orangeSoft}><Label color={c.ink} size={15}>No saved driver. Add one in Profile before going out.</Label></Card>}
    <BigChoice c={c} title="Find a taxi instead" subtitle="Open available transport in Maps" mark="T" tone="blue" active={transport==='other'} onPress={()=>setTransport('other')}/>
    {transport==='trusted' ? <Action c={c} tone="blue" title={sending?'Preparing pickup...':`Ask ${driver?.name||'driver'} to pick me up`}
      height={92} disabled={sending||!place||!driver} onPress={async()=>{setSending(true);try{await onRequest({place,driver});}finally{setSending(false);}}} />
    : <Action c={c} tone="blue" title="Find transport on Maps" height={83} onPress={onFind}/>}
    {driver&&transport==='trusted'?<Action c={c} tone="outline" title={`Call ${driver.name}`} height={59} onPress={()=>onCall(driver.phone)} />:null}
    <Label color={c.muted} size={12} style={{textAlign:'center',lineHeight:19,marginTop:8}}>
      Saved drivers must confirm they are available and sober. Tisvike is not a dispatch service.
    </Label>
  </View>;
}
