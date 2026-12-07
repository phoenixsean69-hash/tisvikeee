import React,{useEffect,useRef,useState} from 'react';
import {AppState,View,Image,Linking,Platform,PanResponder,Pressable} from 'react-native';
import {Card,Label,Action,ScreenHeading,Icon} from '../components/UI';
import {getAvailabilityService,watchTrustedChanges} from '../config/appwrite';
import {canUseTrusted} from '../features/trusted/trusted-core';
// WAYS_LIVE_MAP_V2: the map only renders inside an authorized journey card.
const configuredTileBase=process.env.EXPO_PUBLIC_TISVIKE_WAYS_TILES_URL||'';
const tileBase=configuredTileBase||(__DEV__?'https://tile.openstreetmap.org':'');
const configured=/^https:\/\/[A-Za-z0-9.-]+(?::[0-9]+)?(?:\/[A-Za-z0-9_.-]+)*$/.test(tileBase);
const fixOk=p=>p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Number.isFinite(p.accuracy)&&Number.isFinite(Date.parse(p.receivedAt));
const TILE=256,HEIGHT=310;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const wrap=(x,n)=>((x%n)+n)%n;
function worldPoint(p,z){const n=TILE*2**z,lat=clamp(p.lat,-85.05112878,85.05112878)*Math.PI/180;return {x:wrap((p.lon+180)/360*n,n),y:clamp((1-Math.asinh(Math.tan(lat))/Math.PI)/2*n,0,n-0.000001)};}
function geoPoint(p,z){const n=TILE*2**z;return {lon:wrap(p.x,n)/n*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*clamp(p.y,0,n)/n)))*180/Math.PI};}
function mapOffset(p,center,z){const n=TILE*2**z,a=worldPoint(p,z),b=worldPoint(center,z);return {x:wrap(a.x-b.x+n/2,n)-n/2,y:a.y-b.y};}
function visibleTiles(center,z,w,h){if(w<=0||h<=0)return [];const b=worldPoint(center,z),n=2**z,l=b.x-w/2,t=b.y-h/2,tiles=[];for(let y=Math.max(0,Math.floor(t/TILE));y<=Math.min(n-1,Math.ceil((t+h)/TILE)-1);y++)for(let x=Math.floor(l/TILE);x<=Math.ceil((l+w)/TILE)-1;x++)tiles.push({key:z+':'+x+':'+y,x:wrap(x,n),y,left:x*TILE-l,top:y*TILE-t});return tiles;}
function followCenter(p,center,z,w,h){const d=mapOffset(p,center,z);return Math.abs(d.x)>w*.28||Math.abs(d.y)>h*.28?{lat:p.lat,lon:p.lon}:center;}
function MapCard({c,p}){
 const [enabled,setEnabled]=useState(false),[zoom,setZoom]=useState(16),[size,setSize]=useState({w:0,h:HEIGHT}),[center,setCenter]=useState(()=>({lat:p.lat,lon:p.lon})),[follow,setFollow]=useState(true),[failed,setFailed]=useState(false);
 const latest=useRef({p,center,zoom});latest.current={p,center,zoom};const drag=useRef(null);
 const pan=useRef(null);if(!pan.current)pan.current=PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>8||Math.abs(g.dy)>8,onPanResponderGrant:()=>{const v=latest.current;drag.current={origin:worldPoint(v.center,v.zoom),z:v.zoom};setFollow(false);},onPanResponderMove:(_,g)=>{const d=drag.current;if(d)setCenter(geoPoint({x:d.origin.x-g.dx,y:d.origin.y-g.dy},d.z));},onPanResponderRelease:()=>{drag.current=null;},onPanResponderTerminate:()=>{drag.current=null;},onPanResponderTerminationRequest:()=>false});
 useEffect(()=>{if(follow&&size.w>0)setCenter(old=>followCenter(p,old,zoom,size.w,size.h));},[p.lat,p.lon,follow,zoom,size.w,size.h]);
 const d=mapOffset(p,center,zoom),left=size.w/2+d.x,top=size.h/2+d.y;
 const markerVisible=left>=0&&left<=size.w&&top>=0&&top<=size.h;
 const mpp=40075016.686*Math.max(.000001,Math.cos(clamp(p.lat,-85,85)*Math.PI/180))/(TILE*2**zoom),accuracyRadius=clamp(Math.max(0,p.accuracy)/mpp,0,Math.max(size.w,size.h)*2);
 const tiles=enabled&&configured?visibleTiles(center,zoom,size.w,size.h):[];
 const external='https://www.openstreetmap.org/?mlat='+encodeURIComponent(p.lat)+'&mlon='+encodeURIComponent(p.lon)+'#map='+zoom+'/'+p.lat+'/'+p.lon;
 const recenter=()=>{setCenter({lat:p.lat,lon:p.lon});setFollow(true);};
 const changeZoom=delta=>{setZoom(z=>clamp(z+delta,12,18));if(follow)recenter();};
 const btn=(title,action,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={action} style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center',paddingHorizontal:9,borderWidth:1,borderColor:c.border,borderRadius:9,backgroundColor:c.surface,opacity:disabled ? .45 : 1}}><Label color={c.ink} size={14} weight="800">{title}</Label></Pressable>;
 return <View style={{marginTop:10,gap:8}}>
 {configured?enabled?<>
  <View onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(old=>Math.abs(old.w-width)<.5&&Math.abs(old.h-height)<.5?old:{w:width,h:height});}} style={{height:HEIGHT,width:'100%',overflow:'hidden',borderRadius:12,borderWidth:1,borderColor:c.border,backgroundColor:'#E3E9E9',...(Platform.OS==='web'?{touchAction:'none'}:{})}}>
   <View {...pan.current.panHandlers} style={{position:'absolute',left:0,top:0,right:0,bottom:0,overflow:'hidden'}}>
   {tiles.map(t=><Image key={t.key} accessible={false} source={{uri:tileBase+'/'+zoom+'/'+t.x+'/'+t.y+'.png',...(Platform.OS==='web'?{}:{headers:{'User-Agent':'Tisvike/3.4 (+https://tisvike.vercel.app/)'}})}} onError={()=>setFailed(true)} fadeDuration={0} resizeMode="stretch" style={{position:'absolute',left:t.left,top:t.top,width:TILE,height:TILE}}/>)}
   {markerVisible&&size.w>0?<View pointerEvents="none" style={{position:'absolute',left:0,top:0,right:0,bottom:0}}><View style={{position:'absolute',left:left-accuracyRadius,top:top-accuracyRadius,width:accuracyRadius*2,height:accuracyRadius*2,borderRadius:accuracyRadius,backgroundColor:'#124B9D20',borderColor:'#124B9D55',borderWidth:1}}/><View style={{position:'absolute',left:left-19,top:top-19,width:38,height:38,borderRadius:19,backgroundColor:'#124B9D',borderWidth:3,borderColor:'#FFFFFF',alignItems:'center',justifyContent:'center'}}><Icon name="car" size={22} color="#FFFFFF"/></View></View>:null}
   </View>
   <View style={{position:'absolute',right:4,bottom:4,backgroundColor:'#FFFFFF',paddingHorizontal:5,paddingVertical:3,borderRadius:3}}><Pressable accessibilityRole="link" onPress={()=>Linking.openURL('https://www.openstreetmap.org/copyright').catch(()=>{})}><Label color="#102544" size={10}>{'\u00a9 OpenStreetMap contributors'}</Label></Pressable></View>
  </View>
  <View style={{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'}}>{btn('-',()=>changeZoom(-1),zoom<=12)}{btn('+',()=>changeZoom(1),zoom>=18)}{btn(follow?'Following driver':'Follow driver',recenter)}{btn('Hide map',()=>setEnabled(false))}</View>
  {failed?<Label color={c.orange} size={12}>Some street tiles could not load. The vehicle marker still uses the last received GPS fix.</Label>:null}
  <Label color={c.muted} size={12}>Drag to explore. The blue car marks the latest received location; the shaded circle shows estimated accuracy.</Label>
 </>:<><Label color={c.muted} size={12}>Street tiles are supplied by an external map service. Showing the map reveals the approximate viewed area to that provider.</Label><Action c={c} title="Show live map" icon="route" onPress={()=>{recenter();setFailed(false);setEnabled(true);}}/></>:<Label color={c.orange} size={12}>Street map provider is not configured. Configure an approved HTTPS tile provider for release builds.</Label>}
 <Label color={c.muted} size={12}>GPS accuracy: about {Math.round(p.accuracy)} m</Label>
 <Action c={c} title="Open latest position in map" tone="outline" onPress={()=>Linking.openURL(external).catch(()=>{})}/><Label color={c.muted} size={11}>Opening an external map shares this position with OpenStreetMap.</Label>
 </View>;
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
