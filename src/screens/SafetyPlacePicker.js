// TISVIKE_MAP_PICKER_V2
import React, { useEffect, useRef, useState } from 'react';
import { View, Modal, ScrollView, Alert, Pressable, TextInput, Keyboard, KeyboardAvoidingView, Platform, Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { Label, Field, Action, MiniButton } from '../components/UI';
import { validCoords, placeLabel } from '../data/store';

// One map document per open session. React updates never reload it.
const MAP_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>
html,body,#map{height:100%;width:100%;margin:0;overflow:hidden;background:#e9eef2}#map{touch-action:none}
#cross{position:absolute;z-index:900;left:50%;top:50%;width:32px;height:42px;transform:translate(-50%,-100%);pointer-events:none;display:none}
#notice{position:absolute;z-index:950;top:12px;left:52px;right:10px;background:white;border-radius:6px;padding:8px;font:12px sans-serif;display:none;pointer-events:none}
.leaflet-container{font:12px sans-serif}.leaflet-control-attribution{max-width:100%;font-size:10px}
</style></head><body><div id="map"></div><div id="notice"></div>
<svg id="cross" viewBox="0 0 32 42"><path d="M16 41 C12 32 1 23 1 16 A15 15 0 1 1 31 16 C31 23 20 32 16 41Z" fill="#082b58" stroke="white" stroke-width="2"/><circle cx="16" cy="15" r="5" fill="white"/></svg>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
 function send(data){try{window.ReactNativeWebView.postMessage(JSON.stringify(data));}catch(e){}}
 function notice(message){var n=document.getElementById('notice');n.textContent=message;n.style.display=message?'block':'none';}
 try{
  var map=L.map('map',{inertia:true,inertiaDeceleration:3000,zoomAnimation:true,fadeAnimation:false,markerZoomAnimation:false,worldCopyJump:true,preferCanvas:true,zoomControl:true,maxZoom:19}).setView([-19,29.8],7);
  var selected=false,revision=0,layoutTimer;
  var pin=document.getElementById('cross');
  var tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,detectRetina:false,updateWhenIdle:true,updateWhenZooming:false,keepBuffer:2,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  tiles.on('tileerror',function(){notice('Map tiles unavailable. Try another connection or use search / GPS.');});
  tiles.on('load',function(){notice('');});
  function emitPoint(){if(!selected)return;var p=map.getCenter().wrap();send({type:'point',lat:p.lat,lon:p.lng,revision:revision});}
  function mark(){selected=true;pin.style.display='block';}
  map.on('dragstart',function(){mark();send({type:'moving',revision:revision});});
  map.on('zoomstart',function(){if(selected)send({type:'moving',revision:revision});});
  map.on('moveend',emitPoint);
  map.on('click',function(e){map.stop();mark();send({type:'moving',revision:revision});map.panTo(e.latlng,{animate:true,duration:0.22});emitPointIfSame(e.latlng);});
  function emitPointIfSame(p){if(map.getCenter().distanceTo(p)<0.1)emitPoint();}
  window.tisvikeJump=function(lat,lon,rev,zoom){
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
   map.stop();revision=rev;mark();var target=L.latLng(lat,lon),near=map.getBounds().pad(0.25).contains(target),z=zoom||16;
   map.setView(target,z,{animate:near,pan:{duration:0.25}});
   emitPointIfSame(target);
  };
  window.addEventListener('resize',function(){clearTimeout(layoutTimer);layoutTimer=setTimeout(function(){map.invalidateSize({pan:false,debounceMoveend:true});},100);});
  send({type:'ready'});
 }catch(e){notice('Map could not load. You can still use a saved place or GPS.');send({type:'error'});}
})();
</script></body></html>`;
const MAP_SOURCE = { html: MAP_HTML, baseUrl: 'https://tisvike.vercel.app/' };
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
  const [query,setQuery]=useState(''),[label,setLabel]=useState(''),[point,setPoint]=useState(null);
  const [matches,setMatches]=useState([]),[busy,setBusy]=useState(''),[info,setInfo]=useState('');
  const [moving,setMoving]=useState(false),[mapState,setMapState]=useState('loading'),[keyboardOpen,setKeyboardOpen]=useState(false);
  const web=useRef(null),ready=useRef(false),alive=useRef(true),revision=useRef(0),pending=useRef(null),work=useRef(false),cache=useRef(new Map());
  useEffect(()=>{alive.current=true;const a=Keyboard.addListener('keyboardDidShow',()=>setKeyboardOpen(true)),b=Keyboard.addListener('keyboardDidHide',()=>setKeyboardOpen(false));return()=>{alive.current=false;ready.current=false;a.remove();b.remove();};},[]);
  function inject(p,rev){if(ready.current&&web.current)web.current.injectJavaScript('window.tisvikeJump && window.tisvikeJump('+JSON.stringify(p.lat)+','+JSON.stringify(p.lon)+','+rev+',16);true;');}
  function selectPoint(p,name){
    if(!validCoords(p.lat,p.lon))return;
    const rev=++revision.current;pending.current={p,rev};setPoint(p);setMoving(false);
    if(name)setLabel(placeLabel(name));
    inject(p,rev);
  }
  function receive(e){
    try{const m=JSON.parse(e.nativeEvent.data);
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
      let permission=await Location.getForegroundPermissionsAsync();
      if(permission.status!=='granted'&&permission.canAskAgain!==false)permission=await Location.requestForegroundPermissionsAsync();
      if(!alive.current)return;
      if(permission.status!=='granted')throw Error('Allow location permission to use Android place search.');
      const raw=await Location.geocodeAsync(/zimbabwe/i.test(q)?q:q+', Zimbabwe');
      if(!alive.current)return;
      const results=mapSearchMatches(raw,q);if(cache.current.size>=20)cache.current.clear();cache.current.set(key,results);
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
    if(moving||!point||!validCoords(point.lat,point.lon)||placeLabel(label).length<2){Alert.alert('Pin and name required','Select a location on the map or using search or GPS, and give it a name.');return;}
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
    <View style={{flex:1,minHeight:keyboardOpen?0:110,overflow:'hidden',borderRadius:12,borderWidth:1,borderColor:c.border,backgroundColor:c.surface}}>
      <WebView ref={web} source={MAP_SOURCE} originWhitelist={['https://tisvike.vercel.app','about:blank']} javaScriptEnabled domStorageEnabled scrollEnabled={false} nestedScrollEnabled={false} bounces={false} overScrollMode="never" applicationNameForUserAgent="Tisvike/3.4" onMessage={receive} onError={()=>{ready.current=false;setMapState('error');setMoving(false);}} onShouldStartLoadWithRequest={r=>{if(r.url==='about:blank'||r.url==='https://tisvike.vercel.app/'||r.url==='https://tisvike.vercel.app')return true;if(r.url==='https://www.openstreetmap.org/copyright')Linking.openURL(r.url).catch(()=>{});return false;}} style={{flex:1,backgroundColor:'#E9EEF2'}}/>
    </View>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:7,marginBottom:7,gap:8}}>
      <View style={{flex:1}}><Label color={c.muted} size={12}>{mapState==='loading'?'Loading map...':mapState==='error'?'Map unavailable. Search or GPS still works.':moving?'Moving map...':'Drag the map or tap a point to position the pin.'}</Label></View>
      <Pressable accessibilityRole="button" onPress={useGPS} disabled={!!busy} style={{borderWidth:1,borderColor:c.border,borderRadius:8,padding:9,opacity:busy?0.6:1}}><Label color={c.blue} weight="800" size={12}>{busy==='gps'?'Locating...':'Use GPS'}</Label></Pressable>
    </View>
    {info&&!keyboardOpen?<Label color={c.muted} size={12} lines={3} style={{marginBottom:7}}>{info}</Label>:null}
    <Field c={c} label="Save as" value={label} onChangeText={setLabel} placeholder=""/>
    {!keyboardOpen?<View style={{flexDirection:'row',gap:10,marginBottom:10}}>{[['Latitude',point?.lat],['Longitude',point?.lon]].map(([title,value])=><View key={title} style={{flex:1,paddingVertical:8,paddingHorizontal:10,borderWidth:1,borderColor:c.border,borderRadius:8,backgroundColor:c.surface}}><Label color={c.muted} size={12}>{title}</Label><Label color={c.ink} size={17} weight="800" style={{marginTop:4}}>{Number.isFinite(value)?value.toFixed(6):'Not selected'}</Label></View>)}</View>:null}
    <Action c={c} title={busy==='save'?'Saving...':isSafety?'Save location':'Save destination'} height={52} tone="blue" disabled={moving||!!busy||!point||placeLabel(label).length<2} onPress={save}/>
  </KeyboardAvoidingView>;
}
export default function PlacePicker({visible,...props}){
  return <Modal visible={visible} animationType="slide" onRequestClose={props.onClose}>{visible?<PickerSession {...props}/>:null}</Modal>;
}
