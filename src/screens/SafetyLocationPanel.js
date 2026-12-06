// TISVIKE_LOCATION_ADD_LIVE_V1
// LOCKED_SAFETY_LOCATION_V1
import React,{useEffect,useState} from 'react';
import {View,Alert} from 'react-native';
import {Card,Label,Action,MiniButton} from '../components/UI';
import PlacePicker from './SafetyPlacePicker'; // TISVIKE_MAP_PICKER_V2
import {activeSafetyVenue,LOCK_HOURS} from '../services/safetyLocation';
export default function SafetyLocationPanel({c,model,owner,onChange,onGps,nativeSupported,monitorActive}){
  const [picker,setPicker]=useState(false),[now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer);},[]);
  const venues=(model.safetyVenues||[]).filter(v=>v.owner===owner), active=activeSafetyVenue(model,owner,now);
  function select(p){if(monitorActive){Alert.alert('Safety monitoring active','Stop monitoring before changing the emergency fallback.');return;}Alert.alert('Lock '+p.label+'?', 'Use this as a POSSIBLE location if GPS is unavailable, for '+LOCK_HOURS+' hours. Change or clear it if you leave. Your contact must confirm where you are.',[{text:'Cancel',style:'cancel'},{text:'Lock location',onPress:()=>onChange('lock',p)}]);}
  return <Card c={c} style={{marginBottom:14}}>
    <Label color={c.ink} size={19} weight="900">My safety location</Label>
    <Label color={c.muted} size={13} style={{marginTop:5,lineHeight:19}}>Save places you visit. Lock the place you expect to be at today. Used only if GPS is unavailable.</Label>
    <View style={{marginTop:12,marginBottom:8}}>
      <Label color={active?c.green:c.muted} weight="800" size={15}>{active?'LOCKED: '+active.label:'No location locked'}</Label>
      {active?<Label color={c.muted} size={12} style={{marginTop:4}}>Possible location only. Until {new Date(active.expiresAt).toLocaleString()}</Label>:null}
      {active?<MiniButton c={c} label="Unlock location" onPress={()=>onChange('unlock')}/>:null}
    </View>
    {venues.map(p=><View key={p.id} style={{marginTop:8,paddingTop:9,borderTopWidth:1,borderTopColor:c.border}}>
      <Label color={c.ink} size={15} weight="800">{p.label}</Label>
      <Label color={c.muted} size={12}>{p.lat.toFixed(5)}, {p.lon.toFixed(5)}</Label>
      <View style={{flexDirection:'row',gap:8,marginTop:6,flexWrap:'wrap'}}>
        <MiniButton c={c} label={active?.id===p.id?'Renew lock':'Lock here'} onPress={()=>select(p)}/>
        <MiniButton c={c} danger label="Remove" onPress={()=>Alert.alert('Remove '+p.label+'?', 'This also clears its active lock.',[{text:'Cancel',style:'cancel'},{text:'Remove',style:'destructive',onPress:()=>onChange('remove',p)}])}/>
      </View>
    </View>)}
    <View style={{marginTop:12}}><Action c={c} title="Add a drinking location" tone="outline" icon="pin" onPress={()=>{if(venues.length>=8){Alert.alert('Location limit','Remove a saved location first.');return;}setPicker(true);}}/></View>
    {monitorActive?<Label color={c.muted} size={12}>You can add a location now. Stop monitoring before locking, unlocking or removing saved locations.</Label>:null}
    {!nativeSupported?<Label color={c.orange} size={12} style={{marginTop:6}}>This APK supports the fallback for manual SOS only. A new Android build is needed for automatic locked-screen SOS to use it.</Label>:null}
    <PlacePicker c={c} visible={picker} onClose={()=>setPicker(false)} onGps={onGps} onSave={p=>onChange('add',p)} searchPlaces={venues} purpose="safety"/>
  </Card>;
}
