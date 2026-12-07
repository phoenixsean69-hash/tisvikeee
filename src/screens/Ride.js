// TISVIKE_COMBINED_RELEASE_V2
// U01_USER_MODE_CLEANUP
import React, {useEffect,useState} from 'react';
import { View } from 'react-native';
// TISVIKE_SMS_FIRST_V1 - saved trusted contacts are available offline.
import { Label, ScreenHeading, Action, Card, SectionLabel, MiniButton, Choice, Icon } from '../components/UI';
export default function Ride({c,trip,rideStatus,places,drivers,onRequest,onEnd,onCall,onDirections,onShare,onSafe,onSOS,onProfile,notice,onFind,onTool,rideType,accountId,accountOnline,contacts}) {
  const [placeId,setPlaceId]=useState(''),[driverId,setDriverId]=useState(''),[transport,setTransport]=useState(rideType==='other'?'other':'trusted'),[sending,setSending]=useState(false);
  useEffect(()=>{if(places.length&&!places.find(p=>p.id===placeId))setPlaceId(places[0].id);},[places,placeId]);
  useEffect(()=>{if(drivers.length&&!drivers.find(d=>d.id===driverId))setDriverId(drivers[0].id);},[drivers,driverId]);
  const place=places.find(p=>p.id===placeId),driver=drivers.find(d=>d.id===driverId);
  if(trip)return <View><ScreenHeading c={c} eyebrow="SAFE RIDE" title="Your journey" subtitle="Stay in a safe, well-lit place while waiting."/>
    <Card c={c}><View style={{flexDirection:'row',alignItems:'center',gap:12}}><Icon name="pin" size={28} color={c.orange}/><View style={{flex:1}}><Label color={c.muted} size={12}>Destination</Label><Label color={c.ink} size={26} weight="900">{trip.destination}</Label></View></View><Label color={c.muted} size={14} style={{marginTop:17}}>Driver contacted: {trip.driverName||'Not set'}</Label><Label color={c.orange} size={13} weight="700" style={{marginTop:10}}>{({accepted:'Driver accepted - stay at your pickup point',declined:'Driver declined - choose another safe ride',completed:'Trip completed',cancelled:'Driver cancelled the ride',expired:'Request expired',pending:'Ride request pending',unlinked:'SMS pickup - awaiting direct confirmation'}[rideStatus]|| (trip.delivery==='online'?'Ride request sent - awaiting driver acceptance':'Pickup requested - awaiting direct confirmation'))}</Label></Card>
    <SectionLabel c={c} title="Journey controls"/><Action c={c} title="I'm safe" tone="blue" icon="check" height={64} onPress={onSafe}/><Action c={c} title="Need help" tone="red" icon="shield" height={64} onPress={onSOS}/><Action c={c} title="Share my location" tone="outline" icon="pin" onPress={onShare}/>
    {trip.destLat!=null?<Action c={c} title="Directions (external Maps)" tone="outline" icon="route" onPress={()=>onDirections({lat:trip.destLat,lon:trip.destLon})}/>:null}
    <Action c={c} title="Driver details" tone="outline" icon="user" onPress={()=>onTool('driver')}/><MiniButton c={c} label="End journey" onPress={onEnd}/></View>;
  return <View><ScreenHeading c={c} eyebrow="SAFE RIDE" title="Where are you going?" subtitle="Choose your destination and how you want to get home."/>
    <Card c={c} style={{flexDirection:'row',gap:12,alignItems:'center'}}><Icon name="pin" size={27} color={c.orange}/><View style={{flex:1}}><Label color={c.ink} size={16} weight="800">Pickup: current location</Label><Label color={c.muted} size={12} style={{marginTop:4,lineHeight:18}}>GPS is requested when you ask a driver.</Label></View></Card>
    <SectionLabel c={c} title="Choose your destination"/>{places.length?places.map(p=><Choice key={p.id} c={c} title={p.label} description="Saved location" selected={p.id===placeId} onPress={()=>setPlaceId(p.id)}/>):<Card c={c}><Label color={c.muted} size={14}>No saved places. Pin a destination before going out.</Label><View style={{marginTop:12}}><Action c={c} title="Set up places" onPress={onProfile}/></View></Card>}
    
    <SectionLabel c={c} title="Choose transport"/>{drivers.map(d=><Choice key={d.id} c={c} title={d.name} description="Personal contact - not registry-verified" selected={transport==='trusted'&&driverId===d.id} onPress={()=>{setTransport('trusted');setDriverId(d.id);}}/>)}
    {!drivers.length?<Action c={c} title="Add a trusted driver" tone="outline" icon="user" onPress={onProfile}/>:null}
    <Choice c={c} title="Other transport" description="Search nearby taxis in external Maps" selected={transport==='other'} onPress={()=>setTransport('other')}/>
    <View style={{marginTop:10}}>{transport==='trusted'?<Action c={c} title={sending?'Preparing pickup...':`Ask ${driver?.name||'driver'} to pick me up`} icon="car" height={66} disabled={sending||!place||!driver} onPress={async()=>{setSending(true);try{await onRequest({place,driver});}finally{setSending(false);}}}/>:<Action c={c} title="Find transport on Maps" icon="route" onPress={onFind}/>}
    {driver&&transport==='trusted'?<Action c={c} title={`Call ${driver.name}`} tone="outline" icon="phone" onPress={()=>onCall(driver.phone)}/>:null}<Action c={c} title="Check driver and vehicle" tone="outline" icon="shield" onPress={()=>onTool('driver')}/></View>
    <Label color={c.muted} size={12} style={{lineHeight:18}}>Your driver receives an internet request when connected. SMS is the fallback. Confirm the driver is sober and safe to drive.</Label></View>;
}
