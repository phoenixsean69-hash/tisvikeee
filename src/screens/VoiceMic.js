import React,{useEffect,useRef,useState} from 'react';
import {AppState,View} from 'react-native';
import {ExpoSpeechRecognitionModule,useSpeechRecognitionEvent} from 'expo-speech-recognition';
import {Action,Label} from '../components/UI';
export default function VoiceMic({c,onTranscript,notice}){
 const [listening,setListening]=useState(false),active=useRef(false),mounted=useRef(true),starting=useRef(false);
 useSpeechRecognitionEvent('start',()=>{if(mounted.current&&active.current)setListening(true);});
 useSpeechRecognitionEvent('end',()=>{active.current=false;starting.current=false;if(mounted.current)setListening(false);});
 useSpeechRecognitionEvent('result',e=>{if(mounted.current&&active.current&&e.isFinal&&e.results?.[0]?.transcript)onTranscript(e.results[0].transcript);});
 useSpeechRecognitionEvent('error',()=>{if(active.current&&mounted.current)notice('Voice recognition unavailable','Try again or type the command. Your device speech service may need an internet connection.');active.current=false;starting.current=false;if(mounted.current)setListening(false);});
 useEffect(()=>{mounted.current=true;const stop=()=>{if(active.current){active.current=false;try{ExpoSpeechRecognitionModule.abort();}catch(_){}}};const sub=AppState.addEventListener('change',s=>{if(s!=='active')stop();});return()=>{mounted.current=false;sub.remove();stop();};},[]);
 async function start(){if(active.current||starting.current)return;starting.current=true;try{const p=await ExpoSpeechRecognitionModule.requestPermissionsAsync();if(!p.granted)throw Error('Microphone permission denied.');if(!mounted.current||AppState.currentState!=='active')return;active.current=true;setListening(true);ExpoSpeechRecognitionModule.start({lang:'en-ZA',interimResults:false,continuous:false,maxAlternatives:1});}catch(e){active.current=false;if(mounted.current){setListening(false);notice('Cannot start microphone',e.message);}}finally{starting.current=false;}}
 return <View style={{marginBottom:12}}><Action c={c} title={listening?'Stop listening':'Tap to speak'} icon="mic" tone="orange" onPress={()=>listening?ExpoSpeechRecognitionModule.stop():start()}/><Label color={c.muted} size={12}>Tap to speak, then review the recognized command. No always-on microphone or automatic SOS. The system recognizer may use its speech service online.</Label></View>;
}
