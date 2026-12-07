import PersonalInzwiPanel,{cancelPersonalInzwi} from './PersonalInzwiPanel';
// INZWI_V2_PERSONAL_PANEL
import React,{useEffect,useRef,useState} from 'react';
import {AppState,PermissionsAndroid,Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo-modules-core';
import {Action,Card,Label} from '../../components/UI';
const native=Platform.OS==='android'?requireOptionalNativeModule('TisvikeSafety'):null;
export function stopInzwi(){cancelPersonalInzwi();try{native?.stopInzwi?.();}catch(_){} }
const messages={idle:'Not listening',starting:'Loading model and microphone',ready_prompt:'Preparing ready cue',listening:'Listening for your Shona command',wake_detected:'Wake phrase recognised',ride_detected:'Ride phrase recognised; wait for cue',awaiting_confirmation:'Say Hongu or Kanzura',test_confirmed:'Test complete - no ride or SMS sent',cancelled:'Cancelled - no ride sent',stopped:'Stopped',expired:'Session expired',failed:'Could not start or continue recognition',voice_unavailable:'Old APK: offline speech voice unavailable',microphone_or_model_unavailable:'Microphone or model unavailable'};
// TISVIKE_COMBINED_RELEASE_V2
function LegacyInzwiPanel({c,account,notice,onReviewRide}){
 const owner=account?.user?.id||'',supported=!!native?.startInzwi&&!!native?.inzwiStatus;
 const [status,setStatus]=useState({active:false,status:'idle'}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const alive=useRef(true),current=useRef(owner),starting=useRef(false);current.current=owner;
 function read(){try{if(alive.current&&supported)setStatus(native.inzwiStatus(owner));}catch(e){if(alive.current)setError('Status read: '+String(e?.message||e));}}
 useEffect(()=>{alive.current=true;setStatus({active:false,status:'idle'});setError('');if(!supported)return()=>{alive.current=false};read();const sub=AppState.addEventListener('change',s=>{if(s==='active')read()});const interval=setInterval(()=>{if(AppState.currentState==='active')read()},800);return()=>{alive.current=false;sub.remove();clearInterval(interval)}},[owner,supported]);
 async function start(){if(!owner||!supported||status.active||starting.current)return;starting.current=true;setBusy(true);setError('');try{
  const mic=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);if(mic!==PermissionsAndroid.RESULTS.GRANTED)throw Error('Microphone permission required.');
  if(Number(Platform.Version)>=33){const n=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);if(n!==PermissionsAndroid.RESULTS.GRANTED)throw Error('Allow the persistent listening notification.');}
  // Give the permission dialog time to relinquish window focus before the native guard checks it.
  await new Promise(resolve=>setTimeout(resolve,350));
  if(!alive.current||current.current!==owner||AppState.currentState!=='active')throw Error('Keep Tisvike open and try again.');
  await native.startInzwi(owner);read();
 }catch(e){const message=String(e?.message||e);console.warn('[Inzwi start]',message);if(alive.current&&current.current===owner){setError(message);notice('Inzwi unavailable',message);}}finally{starting.current=false;if(alive.current)setBusy(false)}}
 function stop(){try{native.stopInzwi();read();}catch(e){setError('Stop: '+String(e?.message||e));}}
 return <Card c={c} style={{marginTop:14,marginBottom:14}}>
  <Label color={c.ink} size={20} weight="800">Inzwi V1 - Shona voice</Label>
  <Label color={c.muted} size={14} style={{marginVertical:8,lineHeight:20}}>Offline recognition test for 10 minutes. Wait for the ready cue or listening status before locking. No audio is saved. No rides, SMS or calls will be sent.</Label>
  {!supported?<Label color={c.orange}>Install the new Android development APK.</Label>:<>
   <Label color={c.blue} weight="800" size={15} style={{marginVertical:8}}>{messages[status.status]||'Status unavailable'}</Label>
   {status.diagnosticVersion!==2?<Label color={c.orange} size={13}>Install the Inzwi diagnostics APK to enable the offline beep fallback.</Label>:null}
   {status.audioStage?<Label color={c.ink} size={13}>Engine: {status.audioStage}</Label>:null}
   {typeof status.chunks==='number'?<Label color={c.muted} size={13}>Audio blocks: {status.chunks} | Peak: {Math.round((status.peak||0)*100/32768)}%</Label>:null}
   {status.language?<Label color={c.muted} size={13}>Response: {status.language}</Label>:null}
   {status.voiceDetail?<Label color={c.muted} size={12} style={{marginTop:4}}>{status.voiceDetail}</Label>:null}
   {status.candidate?<Label color={c.ink} size={14} style={{marginTop:6}}>Candidate: {status.candidate} ({Math.round(status.candidateScore*100)}% model score; {status.candidateAccepted?'threshold passed':'below threshold'})</Label>:null}
   {status.phrase?<Label color={c.ink} size={14}>Last threshold-passing phrase: {status.phrase} ({Math.round(status.score*100)}% model score)</Label>:null}
   {status.detail?<Label color={c.red} size={13} style={{marginTop:8}}>Native detail: {status.detail}</Label>:null}
   {error?<Label color={c.red} size={13} style={{marginTop:8}}>Last error: {error}</Label>:null}
   <Label color={c.muted} size={12} style={{marginVertical:8,lineHeight:18}}>Beep fallback: 1 = ready or listening again, 2 = say Hongu or Kanzura, 3 = test completed or cancelled. Turn up media volume. If cues are inaudible, use the status on screen.</Label>
   <Label color={c.ink} size={14} style={{marginVertical:10,lineHeight:22}}>Tisvike / Ndinoda kuenda kumba / Nditsvagire mota / Hongu / Kanzura</Label>
   {status.status==='test_confirmed'&&onReviewRide?<Action c={c} title="Review Safe Ride request" tone="outline" onPress={onReviewRide}/>:null}
   <Action c={c} title="Start locked-phone test" disabled={busy||status.active||!owner} onPress={start}/>
   <Action c={c} title="Stop listening" tone="outline" disabled={!status.active||busy} onPress={stop}/>
  </>}
 </Card>
}

export default PersonalInzwiPanel;
