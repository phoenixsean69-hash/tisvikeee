import React,{useEffect,useRef,useState} from 'react';
import {AppState,View,Image,Linking} from 'react-native';
import {Card,Label,Action,ScreenHeading} from '../components/UI';
import {getAvailabilityService,watchTrustedChanges} from '../config/appwrite';
import {canUseTrusted} from '../features/trusted/trusted-core';
const tileBase=process.env.EXPO_PUBLIC_TISVIKE_WAYS_TILES_URL||'';
const fixOk=p=>p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Number.isFinite(p.accuracy)&&Number.isFinite(Date.parse(p.receivedAt));
function MapCard({c,p}){
 const [zoom,setZoom]=useState(15),[enabled,setEnabled]=useState(false);
 const n=2**zoom,lat=Math.max(-85.05112878,Math.min(85.05112878,p.lat))*Math.PI/180,x=(p.lon+180)/360*n,y=(1-Math.asinh(Math.tan(lat))/Math.PI)/2*n;
 const ix=Math.floor(x),iy=Math.floor(y),size=160,tiles=[];
 const configured=/^https:\/\/[A-Za-z0-9.-]+(?::[0-9]+)?(?:\/[A-Za-z0-9_.-]+)*$/.test(tileBase);
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(iy+dy<0||iy+dy>=n)continue;tiles.push({key:dx+':'+dy,url:tileBase+'/'+zoom+'/'+((ix+dx+n)%n)+'/'+(iy+dy)+'.png',left:160+(ix+dx-x)*size,top:120+(iy+dy-y)*size});}
 const url='https://www.openstreetmap.org/?mlat='+encodeURIComponent(p.lat)+'&mlon='+encodeURIComponent(p.lon)+'#map='+zoom+'/'+p.lat+'/'+p.lon;
 return <View><Label color={c.muted} size={12}>Driver position: {p.lat.toFixed(5)}, {p.lon.toFixed(5)} | accuracy about {Math.round(p.accuracy)} m</Label>{configured?<>{enabled?<><View style={{height:240,width:320,maxWidth:'100%',alignSelf:'center',overflow:'hidden',backgroundColor:c.blueSoft}}>{tiles.map(t=><Image key={t.key} source={{uri:t.url}} style={{position:'absolute',left:t.left,top:t.top,width:size,height:size}}/>)}<View style={{position:'absolute',left:150,top:110,width:20,height:20,borderRadius:10,backgroundColor:c.orange,borderColor:'#fff',borderWidth:3}}/></View><Label color={c.muted} size={11}>Map data: OpenStreetMap contributors; configured tile provider</Label><View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}><Action c={c} title="Zoom out" tone="outline" onPress={()=>setZoom(z=>Math.max(12,z-1))}/></View><View style={{flex:1}}><Action c={c} title="Zoom in" tone="outline" onPress={()=>setZoom(z=>Math.min(17,z+1))}/></View></View></>:<Action c={c} title="Enable live map tiles" tone="outline" onPress={()=>setEnabled(true)}/>}<Label color={c.muted} size={12}>Map tiles reveal the approximate map area to the configured tile provider.</Label></>:<Label color={c.muted} size={12}>In-app street tiles need a configured HTTPS tile provider. You can open the latest point in Maps.</Label>}<Action c={c} title="Open latest position in map" tone="outline" onPress={()=>Linking.openURL(url).catch(()=>{})}/><Label color={c.muted} size={12}>Opening the external map shares this position with OpenStreetMap.</Label></View>;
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
