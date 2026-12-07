// TISVIKE_MAP_PICKER_V2
import React, { useEffect, useRef, useState } from 'react';
import { View, Modal, ScrollView, Alert, Pressable, TextInput, Keyboard, KeyboardAvoidingView, Platform, Linking } from 'react-native';
import SharedMap from '../components/SharedMap';
import * as Location from 'expo-location';
import { Label, Field, Action, MiniButton } from '../components/UI';
import { validCoords, placeLabel } from '../data/store';

const normalize = s => String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
export function localPlaceMatches(places, query) {
  const q=normalize(query);
  if(!q)return [];
  return (places||[]).filter(p=>p&&typeof p.label==='string'&&validCoords(p.lat,p.lon)&&normalize(p.label).includes(q))
    .slice(0,8).map(p=>({label:p.label,lat:p.lat,lon:p.lon,kind:'saved'}));
}
export function mapSearchMatches(raw, query) {
  const seen=new Set();
  return (Array.isArray(raw)?raw:[]).filter(p=>p&&validCoords(p.latitude,p.longitude)).filter(p=>{
    const k=p.latitude.toFixed(5)+','+p.longitude.toFixed(5);if(seen.has(k))return false;seen.add(k);return true;
  }).slice(0,5).map(p=>({label:query,lat:p.latitude,lon:p.longitude,kind:'geocode'}));
}
function PickerSession({c,onClose,onSave,onGps,searchPlaces=[],purpose='safety'}){
  const [manual,setManual]=useState(false),[manualLat,setManualLat]=useState(''),[manualLon,setManualLon]=useState('');
  const [query,setQuery]=useState(''),[label,setLabel]=useState(''),[point,setPoint]=useState(null);
  const [matches,setMatches]=useState([]),[busy,setBusy]=useState(''),[info,setInfo]=useState('');
  const [moving,setMoving]=useState(false),[mapState,setMapState]=useState('loading'),[keyboardOpen,setKeyboardOpen]=useState(false);
  const web=useRef(null),ready=useRef(false),alive=useRef(true),revision=useRef(0),pending=useRef(null),work=useRef(false),cache=useRef(new Map());
  useEffect(()=>{alive.current=true;const a=Keyboard.addListener('keyboardDidShow',()=>setKeyboardOpen(true)),b=Keyboard.addListener('keyboardDidHide',()=>setKeyboardOpen(false));return()=>{alive.current=false;ready.current=false;a.remove();b.remove();};},[]);
  function inject(p,rev){if(ready.current&&web.current)web.current.send({type:'jump',lat:p.lat,lon:p.lon,revision:rev});}
  function selectPoint(p,name){
    if(!validCoords(p.lat,p.lon))return;
    const rev=++revision.current;pending.current={p,rev};setPoint(p);setMoving(false);
    if(name)setLabel(placeLabel(name));
    inject(p,rev);
  }
  function receive(m){
    try{
      if(m.type==='ready'){ready.current=true;setMapState('ready');if(pending.current)inject(pending.current.p,pending.current.rev);return;}
      if(m.type==='error'){ready.current=false;setMapState('error');setMoving(false);return;}
      if(m.revision!==revision.current)return;
      if(m.type==='moving'){setMoving(true);return;}
      if(m.type==='point'&&validCoords(m.lat,m.lon)){const p={lat:m.lat,lon:m.lon};pending.current={p,rev:revision.current};setPoint(p);setMoving(false);}
    }catch(_){}
  }
  async function search(){
    const q=query.trim().slice(0,160);
    if(q.length<2){setInfo('Enter a place name, suburb or address.');return;}
    if(work.current)return;
    Keyboard.dismiss();const saved=localPlaceMatches(searchPlaces,q);setMatches(saved);setInfo('');
    if(saved.length){setInfo('Saved places found. Select one, or search the full address for another place.');return;}
    const key=normalize(q);if(cache.current.has(key)){const a=cache.current.get(key);setMatches(a);setInfo(a.length?'Choose a result and check the pin.':'No matches. Try the town or a nearby landmark.');return;}
    work.current=true;setBusy('search');
    try{
      const endpoint=process.env.EXPO_PUBLIC_TISVIKE_GEOCODER_URL||'';
      let results;
      if(endpoint){
        if(!/^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[A-Za-z0-9_.-]+)*\/?$/.test(endpoint)||/nominatim\.openstreetmap\.org/i.test(endpoint))throw Error('Configure an approved private HTTPS geocoder.');
        const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),10000);
        try{const u=endpoint.replace(/\/$/,'')+'?format=jsonv2&countrycodes=zw&limit=5&q='+encodeURIComponent(q);const res=await fetch(u,{signal:ctrl.signal});if(!res.ok)throw Error('Search service unavailable.');const raw=await res.json();results=(Array.isArray(raw)?raw:[]).slice(0,5).map(r=>({label:String(r.display_name||q).slice(0,160),lat:Number(r.lat),lon:Number(r.lon),kind:'geocode'})).filter(r=>validCoords(r.lat,r.lon));}finally{clearTimeout(timer);}
      }else if(Platform.OS==='web')throw Error('Online browser search needs a configured geocoding service. Saved places and map pins still work.');
      else{
        let permission=await Location.getForegroundPermissionsAsync();
        if(permission.status!=='granted'&&permission.canAskAgain!==false)permission=await Location.requestForegroundPermissionsAsync();
        if(!alive.current)return;
        if(permission.status!=='granted')throw Error('Allow location permission to use Android place search.');
        const raw=await Location.geocodeAsync(/zimbabwe/i.test(q)?q:q+', Zimbabwe');results=mapSearchMatches(raw,q);
      }
      if(!alive.current)return;
      if(cache.current.size>=20)cache.current.clear();cache.current.set(key,results);
      setMatches(results);setInfo(results.length?'Choose a result and check the pin.':'No matches. Try the full address, town or a nearby landmark.');
    }catch(e){if(alive.current)setInfo('Place search unavailable. '+(e?.message||'Check your internet connection.')+' You can still move the map or use GPS.');}
    finally{work.current=false;if(alive.current)setBusy('');}
  }
  async function useGPS(){
    if(work.current)return;work.current=true;setBusy('gps');Keyboard.dismiss();
    try{const loc=await onGps();if(!alive.current)return;const p={lat:loc?.coords?.latitude,lon:loc?.coords?.longitude};if(!validCoords(p.lat,p.lon))throw Error('No valid GPS coordinates returned.');setMatches([]);selectPoint(p);setInfo('GPS position selected. Check the pin before saving.');}
    catch(e){if(alive.current)setInfo('Location unavailable. '+(e?.message||'Try again.'));}
    finally{work.current=false;if(alive.current)setBusy('');}
  }
  function choose(p){Keyboard.dismiss();setMatches([]);selectPoint(p,p.label);setInfo(p.kind==='saved'?'Saved place selected.':'Map match selected. Check its actual position before saving.');}
  // TISVIKE_LOCATION_ADD_LIVE_V1
  async function save(){
    if(work.current)return;
    if(moving||!point||!validCoords(point.lat,point.lon)||placeLabel(label).length<2){setInfo('Select a location and enter its name.');return;}
    work.current=true;setBusy('save');
    try{
      const saved=await onSave({id:String(Date.now()),label:placeLabel(label),lat:point.lat,lon:point.lon});
      if((isSafety?saved===true:saved!==false)&&alive.current)onClose();
      else if(alive.current)setInfo('Location was not saved. Check the message and try again.');
    }catch(e){if(alive.current)setInfo('Location not saved: '+(e?.message||'Try again.'));}
    finally{work.current=false;if(alive.current)setBusy('');}
  }
  const isSafety=purpose==='safety';
  return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:c.canvas,paddingTop:Platform.OS==='android'?20:44,paddingHorizontal:14,paddingBottom:12}}>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
      <Label color={c.ink} weight="900" size={22}>{isSafety?'Pin a safety location':'Pin a destination'}</Label>
      <MiniButton c={c} label="Close" onPress={onClose}/>
    </View>
    <View style={{flexDirection:'row',alignItems:'center',gap:8,marginBottom:8}}>
      <TextInput value={query} onChangeText={v=>{setQuery(v);setMatches([]);setInfo('');}} placeholder="Search places or addresses" placeholderTextColor={c.muted} accessibilityLabel="Search places" returnKeyType="search" onSubmitEditing={search} autoCorrect={false} editable={!busy} style={{flex:1,minHeight:46,borderWidth:1,borderColor:c.border,borderRadius:9,paddingHorizontal:12,color:c.ink,backgroundColor:c.surface,fontSize:15}}/>
      <Pressable accessibilityRole="button" disabled={!!busy} onPress={search} style={{backgroundColor:c.blue,paddingHorizontal:14,minHeight:46,justifyContent:'center',borderRadius:9,opacity:busy?0.6:1}}><Label color={c.trueWhite||'#FFFFFF'} weight="800">{busy==='search'?'Searching':'Search'}</Label></Pressable>
    </View>
    {matches.length>0?<ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:132,flexGrow:0,marginBottom:6,backgroundColor:c.surface,borderRadius:8,borderWidth:1,borderColor:c.border}}>{matches.map((p,i)=><Pressable accessibilityRole="button" key={p.kind+':'+i+':'+p.lat+':'+p.lon} onPress={()=>choose(p)} style={{padding:10,borderBottomWidth:1,borderBottomColor:c.border}}><Label color={c.ink} size={15} weight="800">{p.kind==='saved'?p.label:'Map match '+(i+1)+': '+p.label}</Label><Label color={c.muted} size={12}>{p.kind==='saved'?'Saved location':'Check map position'} - {p.lat.toFixed(5)}, {p.lon.toFixed(5)}</Label></Pressable>)}</ScrollView>:null}
    {!keyboardOpen?<Label color={c.muted} size={11} style={{marginBottom:4}}>Street tiles use an external map provider. Search sends your query to the configured search service or device geocoder.</Label>:null}
    <View style={{flex:1,minHeight:keyboardOpen?0:110,overflow:'hidden',borderRadius:12,borderWidth:1,borderColor:c.border,backgroundColor:c.surface}}>
      <SharedMap ref={web} mode="picker" onMessage={receive} onError={()=>{ready.current=false;setMapState('error');setMoving(false);}}/>
    </View>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:7,marginBottom:7,gap:8}}>
      <View style={{flex:1}}><Label color={c.muted} size={12}>{mapState==='loading'?'Loading map...':mapState==='error'?'Map unavailable. Search or GPS still works.':moving?'Moving map...':'Drag the map or tap a point to position the pin.'}</Label></View>
      <Pressable accessibilityRole="button" onPress={useGPS} disabled={!!busy} style={{borderWidth:1,borderColor:c.border,borderRadius:8,padding:9,opacity:busy?0.6:1}}><Label color={c.blue} weight="800" size={12}>{busy==='gps'?'Locating...':'Use GPS'}</Label></Pressable>
    </View>
    {info&&!keyboardOpen?<Label color={c.muted} size={12} lines={3} style={{marginBottom:7}}>{info}</Label>:null}
    {!keyboardOpen?<MiniButton c={c} label={manual?'Hide coordinate entry':'Enter coordinates manually'} onPress={()=>setManual(v=>!v)}/>:null}
    {manual?<View><View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}><Field c={c} label="Latitude" value={manualLat} onChangeText={setManualLat} keyboardType="numbers-and-punctuation"/></View><View style={{flex:1}}><Field c={c} label="Longitude" value={manualLon} onChangeText={setManualLon} keyboardType="numbers-and-punctuation"/></View></View><MiniButton c={c} label="Use coordinates" onPress={()=>{const lat=Number(manualLat),lon=Number(manualLon);if(!manualLat.trim()||!manualLon.trim()||!validCoords(lat,lon)){setInfo('Enter valid coordinates.');return;}selectPoint({lat,lon});setManual(false);Keyboard.dismiss();}}/></View>:null}
    <Field c={c} label="Save as" value={label} onChangeText={setLabel} placeholder=""/>
    {!keyboardOpen?<View style={{flexDirection:'row',gap:10,marginBottom:10}}>{[['Latitude',point?.lat],['Longitude',point?.lon]].map(([title,value])=><View key={title} style={{flex:1,paddingVertical:8,paddingHorizontal:10,borderWidth:1,borderColor:c.border,borderRadius:8,backgroundColor:c.surface}}><Label color={c.muted} size={12}>{title}</Label><Label color={c.ink} size={17} weight="800" style={{marginTop:4}}>{Number.isFinite(value)?value.toFixed(6):'Not selected'}</Label></View>)}</View>:null}
    <Action c={c} title={busy==='save'?'Saving...':isSafety?'Save location':'Save destination'} height={52} tone="blue" disabled={moving||!!busy||!point||placeLabel(label).length<2} onPress={save}/>
  </KeyboardAvoidingView>;
}
export default function PlacePicker({visible,...props}){
  return <Modal visible={visible} animationType="slide" onRequestClose={props.onClose}>{visible?<PickerSession {...props}/>:null}</Modal>;
}
