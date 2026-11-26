import React, { useEffect, useState } from 'react';
import { View, Modal, ScrollView, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import { Label, Field, Action, Card, MiniButton } from '../components/UI';
import { validCoords, placeLabel } from '../data/store';

// OpenStreetMap/Leaflet map requires internet. Manual coordinates and GPS work offline.
// A location is ONLY saved when the person explicitly selects a coordinate and label.
function mapHtml(lat, lon) {
  const coords = JSON.stringify([lat, lon]);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
  <style>html,body,#map{height:100%;width:100%;margin:0}body{background:#E9EEF7}</style></head>
  <body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>try{const initial=${coords};const map=L.map('map').setView(initial,15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'OpenStreetMap'}).addTo(map);
  let marker;map.on('click',e=>{const {lat,lng}=e.latlng;if(marker){marker.setLatLng(e.latlng)}else{marker=L.marker(e.latlng).addTo(map)}
  window.ReactNativeWebView.postMessage(JSON.stringify({lat:lat,lon:lng}));});
  window.addEventListener('message',event=>{try{const p=JSON.parse(event.data);if(p.lat&&p.lon)map.setView([p.lat,p.lon],16)}catch(_){} });
  }catch(e){document.getElementById('map').innerText='Map unavailable. Use GPS or enter coordinates below.'}</script></body></html>`;
}
export default function PlacePicker({ c, visible, onClose, onSave, onGps }) {
  const [label, setLabel] = useState('');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [center, setCenter] = useState([-17.8252, 31.0530]);
  const [webKey, setWebKey] = useState(0);
  useEffect(() => { if (visible) { setLabel(''); setLat(''); setLon(''); } }, [visible]);
  const useGPS = async () => {
    try {
      const loc = await onGps();
      const a = loc.coords.latitude, b = loc.coords.longitude;
      setLat(a.toFixed(6)); setLon(b.toFixed(6)); setCenter([a,b]); setWebKey(i => i+1);
    } catch (e) { Alert.alert('Location unavailable', e.message); }
  };
  const save = () => {
    const la = Number(lat), lo = Number(lon);
    if (!lat.trim() || !lon.trim() || !validCoords(la, lo) || placeLabel(label).length < 2) {
      Alert.alert('Pin and label required', 'Choose a point on the map (or use GPS) and give it a name such as Home, Auntie or Campus.'); return;
    }
    onSave({ id: `${Date.now()}`, label: placeLabel(label), lat: la, lon: lo });
    onClose();
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingTop: 48, backgroundColor: c.canvas, flexGrow: 1 }}>
      <Label color={c.ink} weight="900" size={27}>Pin a safe place</Label>
      <Label color={c.muted} size={14} style={{ marginTop: 6, marginBottom: 14 }}>Set this up while sober. Tap the map or use GPS, then name the place.</Label>
      <View style={{ height: 305, overflow: 'hidden', borderRadius: 16, borderWidth: 2, borderColor: c.border, marginBottom: 12 }}>
        <WebView key={webKey} source={{ html: mapHtml(...center), baseUrl: 'https://tisvike.local/' }}
          originWhitelist={['*']} javaScriptEnabled onMessage={e=>{try {const p=JSON.parse(e.nativeEvent.data);if(validCoords(p.lat,p.lon)){setLat(p.lat.toFixed(6));setLon(p.lon.toFixed(6));}}catch(_){}}} />
      </View>
      <Action c={c} title="Use where I am now" tone="blue" height={59} onPress={useGPS} />
      <Card c={c}>
        <Field c={c} label="Save as" value={label} onChangeText={setLabel} placeholder="Home / Campus / Auntie" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field c={c} label="Latitude" value={lat} onChangeText={setLat} placeholder="-17.825200" keyboardType="numbers-and-punctuation" /></View>
          <View style={{ flex: 1 }}><Field c={c} label="Longitude" value={lon} onChangeText={setLon} placeholder="31.053000" keyboardType="numbers-and-punctuation" /></View>
        </View>
        <Label color={c.muted} size={12}>A map pin is a coordinate, not proof that a destination is safe or accessible.</Label>
      </Card>
      <Action c={c} title="Save this destination" tone="orange" height={72} onPress={save} />
      <MiniButton c={c} label="Cancel" onPress={onClose} />
    </ScrollView>
  </Modal>;
}
