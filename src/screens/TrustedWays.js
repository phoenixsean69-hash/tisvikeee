import React,{useEffect,useRef,useState} from 'react';
import {AppState,View,Linking} from 'react-native';
import SharedMap from '../components/SharedMap';
import {Card,Label,Action,ScreenHeading,Icon} from '../components/UI';
import {getAvailabilityService,watchTrustedChanges} from '../config/appwrite';
import {canUseTrusted} from '../features/trusted/trusted-core';
// WAYS_LIVE_MAP_V2: the map only renders inside an authorized journey card.
const configuredTileBase=process.env.EXPO_PUBLIC_TISVIKE_WAYS_TILES_URL||'';
const tileBase=configuredTileBase||(__DEV__?'https://tile.openstreetmap.org':'');
const configured=/^https:\/\/[A-Za-z0-9.-]+(?::[0-9]+)?(?:\/[A-Za-z0-9_.-]+)*$/.test(tileBase);
const fixOk=p=>p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Number.isFinite(p.accuracy)&&Number.isFinite(Date.parse(p.receivedAt));
function MapCard({c,p}){
 const [enabled,setEnabled]=useState(false),[error,setError]=useState(false);const map=useRef(null),ready=useRef(false),latest=useRef(p);latest.current=p;
 const publish=()=>{const v=latest.current;if(ready.current&&fixOk(v))map.current?.send({type:'fix',lat:v.lat,lon:v.lon,accuracy:v.accuracy});};
 useEffect(()=>{if(enabled)publish();},[enabled,p.lat,p.lon,p.accuracy]);
 const external='https://www.openstreetmap.org/?mlat='+encodeURIComponent(p.lat)+'&mlon='+encodeURIComponent(p.lon)+'#map=16/'+p.lat+'/'+p.lon;
 return <View style={{marginTop:10,gap:8}}>{configured?enabled?<><View style={{height:340,width:'100%',overflow:'hidden',borderRadius:12,borderWidth:1,borderColor:c.border}}><SharedMap ref={map} mode="live" onMessage={m=>{if(m.type==='ready'){ready.current=true;publish();}if(m.type==='error'){ready.current=false;setError(true);}}} onError={()=>{ready.current=false;setError(true);}}/></View>{error?<Label color={c.orange} size={12}>Map could not load. Close and reopen it to retry.</Label>:null}<Action c={c} title="Hide map" tone="outline" onPress={()=>{ready.current=false;setEnabled(false);}}/><Label color={c.muted} size={12}>Pinch or drag to explore. Tap Follow driver to resume following.</Label></>:<><Label color={c.muted} size={12}>Street tiles are supplied by an external service. Showing the map reveals the approximate viewed area to that provider.</Label><Action c={c} title="Show live map" icon="route" onPress={()=>{setError(false);setEnabled(true);}}/></>:<Label color={c.orange} size={12}>Street map provider not configured. Configure an approved HTTPS tile provider for release builds.</Label>}
 <Label color={c.muted} size={12}>GPS accuracy: about {Math.round(p.accuracy)} m</Label><Action c={c} title="Open latest position in map" tone="outline" onPress={()=>Linking.openURL(external).catch(()=>{})}/><Label color={c.muted} size={11}>Opening an external map shares this position with OpenStreetMap.</Label></View>;
}
export default function TrustedWays({c,account,onNavigate}){
 const owner=account.user?.id,online=canUseTrusted(account,'trusted_user');
 const [rows,setRows]=useState([]),[status,setStatus]=useState('Connecting to Ways...'),[verified,setVerified]=useState(0),[clock,setClock]=useState(Date.now());
 const scope=useRef(0);
 useEffect(()=>{const epoch=++scope.current;setRows([]);setVerified(0);setStatus(online?'Connecting to Ways...':'Sign in and connect to view journeys.');if(!owner||!online)return;
 let busy=false,dirty=false,timer=null,foreground=AppState.currentState==='active'||AppState.currentState==null,revision=0;const current=()=>scope.current===epoch;
 async function load(){if(!current()||!foreground)return;if(busy){dirty=true;return;}busy=true;dirty=false;const ticket=revision;try{const r=await getAvailabilityService().run({op:'ways.monitor.list'});if(!Array.isArray(r.journeys)||r.journeys.some(j=>!/^[a-f0-9]{32}$/.test(j.requestId)||j.location&&!fixOk(j.location)))throw Error('invalid_response');if(current()&&foreground&&ticket===revision){setRows(r.journeys);setVerified(Date.now());setStatus('');}}catch(_){if(current()){setRows([]);setVerified(0);setStatus('Connection unavailable. Journey access could not be confirmed.');}}finally{busy=false;if(dirty&&current())kick();}}
 function kick(){if(!current()||!foreground)return;dirty=true;if(!timer)timer=setTimeout(()=>{timer=null;load();},300);}
 const unavailable=()=>{if(current()){setStatus('Reconnecting to live updates...');kick();}};
 const stop1=watchTrustedChanges(owner,kick,unavailable,'ways_signals'),stop2=watchTrustedChanges(owner,kick,unavailable);
 const app=AppState.addEventListener('change',s=>{foreground=s==='active';revision++;if(foreground)kick();else if(current()){setRows([]);setVerified(0);}});
 // Safety revalidation: no full-screen reload. Covers missed WebSocket events and expired access.
 const interval=setInterval(()=>{if(AppState.currentState==='active'||AppState.currentState==null)kick();},20000);
 const tick=setInterval(()=>setClock(Date.now()),1000);kick();return()=>{scope.current++;clearTimeout(timer);clearInterval(interval);clearInterval(tick);app.remove();stop1();stop2();};
 },[owner,online]);
 const valid=online&&verified>0&&clock-verified<45000;
 return <View><ScreenHeading c={c} title="Ways" subtitle="Live journeys of people who trust you"/>{status?<Label color={c.muted} size={13}>{status}</Label>:null}{valid&&rows.length?rows.map(j=>{const p=j.location,age=p?Math.max(0,Math.floor((clock-Date.parse(p.receivedAt))/1000)):0;return <Card c={c} key={j.requestId} style={{marginBottom:12}}><Label color={c.ink} size={21} weight="900">{j.passengerName||'Passenger'}</Label><Label color={c.ink}>Driver: {j.driverName||'Assigned driver'}</Label><Label color={c.muted}>Destination: {j.destination}</Label><Label color={c.muted}>Accepted: {new Date(j.acceptedAt).toLocaleString()}</Label>{p?<><Label color={age>45?c.orange:c.green} weight="800">{age>45?'Last known location - signal delayed':'Location received'} | {age} s ago</Label><MapCard c={c} p={p}/></>:<Label color={c.orange}>Driver accepted. Waiting for GPS from the driver.</Label>}</Card>}):<Card c={c}><Label color={c.ink} size={19} weight="800">{valid?'No active journeys':'Waiting for confirmed access'}</Label><Label color={c.muted} size={14}>Tracking starts when an assigned driver accepts a linked pickup. It ends on completion or cancellation.</Label></Card>}<Action c={c} title="Manage people" tone="outline" onPress={()=>onNavigate('people')}/></View>;
}
