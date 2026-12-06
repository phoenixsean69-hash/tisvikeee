import React,{useEffect,useRef,useState} from 'react';
import {AppState,PermissionsAndroid,Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo-modules-core';
import {Action,Card,Label} from '../../components/UI';
const native=Platform.OS==='android'?requireOptionalNativeModule('TisvikeSafety'):null;
export function stopInzwi(){try{native?.stopInzwi?.();}catch(_){} }
const messages={idle:'Not listening',starting:'Preparing voice engine',listening:'Listening for your Shona command',wake_detected:'Wake phrase recognised',ride_detected:'Ride phrase recognised',awaiting_confirmation:'Say Hongu or Kanzura',test_confirmed:'Test complete — no ride or SMS sent',cancelled:'Cancelled — no ride sent',stopped:'Stopped',expired:'Session expired',failed:'Could not start',voice_unavailable:'No suitable offline speech voice available',microphone_or_model_unavailable:'Microphone or model unavailable'};
export default function InzwiPanel({c,account,notice}){
 const owner=account?.user?.id||'',supported=!!native?.startInzwi&&!!native?.inzwiStatus;
 const [status,setStatus]=useState({active:false,status:'idle'}),[busy,setBusy]=useState(false);const alive=useRef(true);const current=useRef(owner);current.current=owner;
 function read(){try{if(alive.current&&supported)setStatus(native.inzwiStatus(owner));}catch(_){}}
 useEffect(()=>{alive.current=true;if(!supported)return()=>{alive.current=false};read();const sub=AppState.addEventListener('change',s=>{if(s==='active')read()});const interval=setInterval(()=>{if(AppState.currentState==='active')read()},800);return()=>{alive.current=false;sub.remove();clearInterval(interval)}},[owner,supported]);
 async function start(){if(!owner||!supported||status.active||busy)return;setBusy(true);try{
  const mic=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);if(mic!==PermissionsAndroid.RESULTS.GRANTED)throw Error('Microphone permission required.');
  if(Number(Platform.Version)>=33){const n=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);if(n!==PermissionsAndroid.RESULTS.GRANTED)throw Error('Allow the persistent listening notification.');}
  if(!alive.current||current.current!==owner||AppState.currentState!=='active')throw Error('Keep Tisvike open and try again.');
  await native.startInzwi(owner);read();
 }catch(e){if(alive.current)notice('Inzwi unavailable',e.message)}finally{if(alive.current)setBusy(false)}}
 return <Card c={c} style={{marginTop:14,marginBottom:14}}><Label color={c.ink} size={20} weight="800">Inzwi V1 · Shona voice</Label><Label color={c.muted} size={14} style={{marginVertical:8,lineHeight:20}}>Recognition test. Enable for 10 minutes, wait for the audible prompt, then lock your phone. Audio is processed locally and not saved. No ride, SMS or call will be sent.</Label>{!supported?<Label color={c.orange}>Install the new Android development APK.</Label>:<><Label color={c.blue} weight="800" size={15} style={{marginVertical:8}}>{messages[status.status]||'Status unavailable'}</Label>{status.phrase?<Label color={c.ink} size={14}>Last candidate: {status.phrase} ({Math.round(status.score*100)}% model score)</Label>:null}{status.language?<Label color={c.muted} size={12}>Spoken prompts: {status.language}</Label>:null}<Label color={c.ink} size={14} style={{marginVertical:10,lineHeight:22}}>Tisvike · Ndinoda kuenda kumba · Nditsvagire mota · Hongu · Kanzura</Label><Action c={c} title="Start locked-phone test" disabled={busy||status.active||!owner} onPress={start}/><Action c={c} title="Stop listening" tone="outline" disabled={!status.active} onPress={()=>{stopInzwi();read()}}/></>}</Card>
}
