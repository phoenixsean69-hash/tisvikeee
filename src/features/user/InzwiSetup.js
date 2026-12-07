import React,{useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {requireOptionalNativeModule} from 'expo-modules-core';
import {Action,Card,Label} from '../../components/UI';
import {SKIPPED,voiceSetupKey,setupState} from './inzwi-setup-core.mjs';
const native=Platform.OS==='android'?requireOptionalNativeModule('TisvikeSafety'):null;
const supported=!!native?.personalVoiceInfo&&!!native?.capturePersonalVoice;
export default function InzwiSetup({c,owner,onOpen}){
 const key=voiceSetupKey(owner);
 const [state,setState]=useState('loading'),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const active=useRef(false),generation=useRef(0),inFlight=useRef(false);
 useEffect(()=>{
  active.current=true;const ticket=++generation.current;setState('loading');setError('');setSaving(false);inFlight.current=false;
  if(!supported||!key){setState('hidden');return()=>{active.current=false;generation.current++;};}
  Promise.allSettled([Promise.resolve().then(()=>AsyncStorage.getItem(key)),Promise.resolve().then(()=>native.personalVoiceInfo(owner))]).then(([saved,info])=>{
   if(!active.current||generation.current!==ticket)return;
   const next=setupState({supported,owner,stored:saved.status==='fulfilled'?saved.value:null,profile:info.status==='fulfilled'?info.value:null});
   setState(next);
   if(next==='offer'&&info.status==='rejected')setError('Open Inzwi to check your saved voice profile.');
  });
  return()=>{active.current=false;generation.current++;};
 },[owner,key]);
 async function skip(){
  if(!key||inFlight.current||state!=='offer')return;
  inFlight.current=true;setSaving(true);setError('');const ticket=generation.current;
  try{await AsyncStorage.setItem(key,SKIPPED);if(active.current&&generation.current===ticket)setState('hidden');}
  catch(_){if(active.current&&generation.current===ticket)setError('Could not save your choice. You can leave this setup and continue using Tisvike.');}
  finally{if(active.current&&generation.current===ticket){inFlight.current=false;setSaving(false);}}
 }
 if(state!=='offer')return null;
 return <Card c={c} style={{marginTop:14,marginBottom:14}}>
  <Label color={c.ink} size={20} weight="800">Set up Inzwi</Label>
  <Label color={c.muted} size={14} style={{lineHeight:20,marginVertical:8}}>Teach Inzwi to recognise your own Shona voice. Record five phrases six times each. Your voice features stay on this phone. Microphone access is requested only when you choose to record or listen.</Label>
  <Label color={c.muted} size={13} style={{marginBottom:8}}>Optional. Recognition can miss commands and does not automatically send ride requests or emergency messages.</Label>
  <Action c={c} title="Set up my voice" icon="mic" disabled={saving} onPress={onOpen}/>
  <Action c={c} title="Skip setup" tone="outline" disabled={saving} onPress={skip}/>
  <Label color={c.muted} size={12}>You can enrol or retrain later in Voice commands.</Label>
  {error?<Label color={c.red} size={13}>{error}</Label>:null}
 </Card>;
}
