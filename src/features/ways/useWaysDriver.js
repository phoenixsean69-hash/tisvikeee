import {useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import * as Location from 'expo-location';
import {getAvailabilityService} from '../../config/appwrite';
export default function useWaysDriver({owner,online,summary,notice}){
 const report=useRef(notice);report.current=notice;const [status,setStatus]=useState('');
 const events=summary?.owner===owner?summary.events||[]:[];
 const closed=new Set(events.filter(e=>e.kind!=='accepted').map(e=>e.requestId));
 const key=[...new Set(events.filter(e=>e.kind==='accepted'&&!closed.has(e.requestId)).map(e=>e.requestId))].sort().join(',');
 useEffect(()=>{
  setStatus('');if(!owner||!online||!key)return;
  if(key.includes(',')){setStatus('Ways paused: more than one pickup is active.');return;}
  let alive=true,watch=null,starting=false,busy=false,allowed=[],last=0,epoch=0,permissionBlocked=false;
  const web=Platform.OS==='web';
  const foreground=()=>web?(typeof document!=='undefined'&&document.visibilityState!=='hidden'):AppState.currentState==='active';
  const stop=()=>{epoch++;if(watch){watch.remove();watch=null;}allowed=[];};
  async function publish(p,ticket){
   if(!alive||ticket!==epoch||busy||!foreground()||Date.now()-last<12000)return;
   const {latitude:lat,longitude:lon,accuracy}=p.coords||{};if(![lat,lon,accuracy,p.timestamp].every(Number.isFinite)||Date.now()-p.timestamp>60000)return;
   busy=true;last=Date.now();try{for(const requestId of allowed){if(!alive||ticket!==epoch)break;try{const response=await getAvailabilityService().run({op:'ways.location.publish',requestId,lat,lon,accuracy,observedAt:new Date(p.timestamp).toISOString()});if(alive&&ticket===epoch&&response.stored===true)setStatus(web?'Ways browser location shared with authorized Trusted Users.':'Ways location shared with authorized Trusted Users.');}catch(e){if(e?.message==='ways_tracking_ended'){allowed=allowed.filter(x=>x!==requestId);if(!allowed.length)stop();}if(alive&&ticket===epoch)setStatus('Ways location not confirmed. Check connection.');}}}finally{busy=false;}
  }
  async function start(){if(!alive||starting||watch||permissionBlocked||!foreground())return;starting=true;const ticket=epoch;
   try{const result=await getAvailabilityService().run({op:'ways.driver.active'});if(!alive||ticket!==epoch)return;allowed=(result.journeys||[]).map(x=>x.requestId).filter(id=>key.split(',').includes(id));if(!allowed.length){setStatus('');return;}if(allowed.length!==1){report.current?.('Ways location paused','More than one linked pickup is active. Complete or cancel the extra pickup before location sharing resumes.');return;}
   if(web){
    const geo=typeof navigator!=='undefined'?navigator.geolocation:null;
    if(!geo||typeof geo.watchPosition!=='function'){setStatus('Ways location unavailable: browser geolocation is not supported.');permissionBlocked=true;return;}
    if(!foreground())return;
    setStatus('Ways waiting for browser location...');
    let failed=false;
    const id=geo.watchPosition(p=>{if(!alive||ticket!==epoch||!foreground())return;const accuracy=p?.coords?.accuracy;if(!Number.isFinite(accuracy)||accuracy<0||accuracy>10000){setStatus('Ways needs a more accurate browser location.');return;}publish(p,ticket);},e=>{if(!alive||ticket!==epoch)return;failed=true;permissionBlocked=e?.code===1;stop();setStatus(permissionBlocked?'Ways location paused: allow location for this site, then return to the driver window.':'Ways browser location unavailable. Check location services; retrying.');},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
    const w={remove:()=>geo.clearWatch(id)};
    if(failed||!alive||ticket!==epoch||!foreground())w.remove();else watch=w;
    return;
   }
   const p=await Location.requestForegroundPermissionsAsync();if(!alive||ticket!==epoch)return;if(p.status!=='granted'){permissionBlocked=true;setStatus('Ways location paused: GPS permission required.');report.current?.('Ways location unavailable','Allow location access to share the vehicle position during linked rides.');return;}
   const w=await Location.watchPositionAsync({accuracy:Location.Accuracy.Balanced,timeInterval:12000,distanceInterval:0},p=>publish(p,ticket));if(!alive||ticket!==epoch||!foreground())w.remove();else {watch=w;setStatus('Ways waiting for a GPS fix...');}
   }catch(_){if(alive&&ticket===epoch)setStatus('Ways location unavailable. Check GPS and connectivity.');}finally{starting=false;}}
  const resume=()=>{if(foreground()){permissionBlocked=false;start();}else stop();};
  const sub=AppState.addEventListener('change',s=>{if(s==='active')resume();else if(!web||!foreground())stop();});
  if(web){document.addEventListener('visibilitychange',resume);window.addEventListener('focus',resume);window.addEventListener('online',resume);}
  const retry=setInterval(()=>{if(!watch&&!permissionBlocked)start();},20000);start();return()=>{alive=false;stop();clearInterval(retry);sub.remove();if(web){document.removeEventListener('visibilitychange',resume);window.removeEventListener('focus',resume);window.removeEventListener('online',resume);}};
 },[owner,online,key]);
 return owner&&online&&key?status:'';
}
