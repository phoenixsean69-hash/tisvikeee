import React,{useEffect,useRef,useState} from 'react';
import {AppState,View,Switch,Pressable} from 'react-native';
import {Label,P} from './DriverUI';
import EstablishmentAvailability from './EstablishmentAvailability';
import {getAvailabilityService} from '../../config/appwrite';
export default function LiveAvailability({account}){
 const owner=account?.user?.id,online=account?.status==='signedIn'&&account.onlineConfirmed===true;
 const [showEstablishment,setShowEstablishment]=useState(false);
 const [state,setState]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');const scope=useRef(0),running=useRef(false);
 async function run(available){if(!owner||!online||running.current)return;const ticket=scope.current;running.current=true;setBusy(true);setError('');try{const result=await getAvailabilityService().run(available===undefined?{op:'onlineRide.availability.get'}:{op:'onlineRide.availability.set',available});if(scope.current===ticket)setState({...result,owner});}catch(e){if(scope.current===ticket)setError(e.message==='driver_verification_required'?'Complete driver verification and licence review.':'Availability could not be confirmed.');}finally{if(scope.current===ticket){running.current=false;setBusy(false);}}}
 useEffect(()=>{scope.current++;running.current=false;setState(null);setBusy(false);setError('');if(!online)return;run();const sub=AppState.addEventListener('change',s=>{if(s==='active')run();});return()=>{scope.current++;sub.remove();};},[owner,online]);
 const ready=state?.owner===owner&&state?.eligible===true;const available=online&&ready&&state.available===true;
 return <View style={{alignItems:'center',width:'100%',gap:5}}><Switch value={!!available} disabled={busy||!online||!ready} onValueChange={v=>run(v)} accessibilityLabel="Available for private rides" trackColor={{false:'#D7DCE3',true:P.orange}}/><Label size={12} weight="700">Available for rides</Label><Label size={11} color={P.muted} style={{textAlign:'center'}}>{error||(!online?'Connect to receive internet requests':busy&&!state?'Checking availability...':!state?'Availability not confirmed':!ready?'Driver verification or licence review required':available?'Accepting private ride requests':'Off duty')}</Label>{error?<Pressable onPress={()=>run()} disabled={busy}><Label color={P.navy} size={12}>Try again</Label></Pressable>:null}<Pressable accessibilityRole="button" onPress={()=>setShowEstablishment(v=>!v)}><Label color={P.navy} size={11}>{showEstablishment?'Hide establishment check-in':'Establishment check-in'}</Label></Pressable>{showEstablishment?<EstablishmentAvailability account={account}/>:null}</View>;
}
