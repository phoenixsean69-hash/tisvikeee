import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {getAvailabilityService,watchTrustedChanges} from '../../config/appwrite';
// Each subscriber owns its socket and ignores callbacks after sign-out/account changes.
export function useRideEvents(owner,online,load,onError,scopeKey=''){
 const latest=useRef({load,onError});latest.current={load,onError};
 useEffect(()=>{if(!owner||!online)return;let alive=true,busy=false,dirty=false,timer=null,settle=null,revision=0;
 const foreground=()=>AppState.currentState==='active'||AppState.currentState==null;
 function kick(){if(!alive||!foreground())return;dirty=true;if(timer||busy)return;timer=setTimeout(()=>{timer=null;run();},120);}
 async function run(){if(!alive||!foreground()||busy)return;busy=true;dirty=false;const ticket=revision;const current=()=>alive&&ticket===revision&&foreground();try{await latest.current.load(current);}catch(e){if(current())latest.current.onError?.(e);}finally{busy=false;if(dirty)kick();}}
 const reconnect=()=>{kick();clearTimeout(settle);settle=setTimeout(kick,1000);};
 const stop=watchTrustedChanges(owner,kick,()=>{if(alive)latest.current.onError?.();},'ride_signals');
 const app=AppState.addEventListener('change',state=>{revision++;if(state==='active')reconnect();});
 const web=typeof window!=='undefined'&&typeof window.addEventListener==='function';if(web){window.addEventListener('online',reconnect);window.addEventListener('focus',reconnect);}
 reconnect();return()=>{alive=false;clearTimeout(timer);clearTimeout(settle);app.remove();stop();if(web){window.removeEventListener('online',reconnect);window.removeEventListener('focus',reconnect);}};
 },[owner,online,scopeKey]);
}
const statuses=['pending','accepted','declined','completed','cancelled','expired','unlinked'];
export function usePassengerRide({owner,online,trip,notice}){
 const rid=trip?.owner===owner&&trip?.requestId||null;const [state,setState]=useState(null);const last=useRef(null);
 useEffect(()=>{last.current=null;setState(null);},[owner,rid]);
 useRideEvents(rid?owner:null,online,async current=>{const r=await getAvailabilityService().run({op:'onlineRide.status',requestId:rid});if(!current()||!statuses.includes(r.status))return;const prev=last.current;last.current=r.status;setState({owner,rid,status:r.status});if(prev!==r.status&&['accepted','declined','completed','cancelled'].includes(r.status)){const messages={accepted:'Your driver accepted. Stay at the pickup point.',declined:'Your driver declined. Choose another safe ride.',completed:'Your driver marked the journey complete.',cancelled:'Your driver cancelled the pickup.'};notice('Ride update',messages[r.status]);}},null,rid||'');
 return state?.owner===owner&&state.rid===rid?state.status:null;
}
export function useTrustedRideNotice({owner,online,notice}){
 const known=useRef(null);useEffect(()=>{known.current=null;},[owner]);
 useRideEvents(owner,online,async current=>{const r=await getAvailabilityService().run({op:'ways.journeys.list'});if(!current()||!Array.isArray(r.journeys))return;const next=new Set(r.journeys.map(j=>j.requestId));const previous=known.current;known.current=next;if(previous){const additions=r.journeys.filter(j=>!previous.has(j.requestId));if(additions.length)notice('Journey started',additions.length===1?(additions[0].passengerName||'Someone you trust')+': the driver accepted. Open Ways to monitor the journey.':'Open Ways to view the new active journeys.');}},null);
}
