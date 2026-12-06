import React,{useState,useCallback} from 'react';
import {Action,Card,Label} from '../components/UI';
import SmsJourneyPanel from './SmsJourneyPanel';
import BackgroundJourneyPanel from './BackgroundJourneyPanel';
export default function JourneyTransportPanel(props){const {c,onSessionChange}=props;const [mode,setMode]=useState('sms'),[active,setActive]=useState(false);const change=useCallback(v=>{setActive(v);onSessionChange?.(v);},[onSessionChange]);return <><Card c={c}><Label color={c.ink} weight="800">Location sharing method</Label><Action c={c} title="SMS - no mobile data" tone={mode==='sms'?'blue':'outline'} disabled={active||mode==='sms'} onPress={()=>setMode('sms')}/><Action c={c} title="Online private link (optional)" tone={mode==='online'?'blue':'outline'} disabled={active||mode==='online'} onPress={()=>setMode('online')}/></Card>{mode==='sms'?<SmsJourneyPanel {...props} onSessionChange={change}/>:<BackgroundJourneyPanel {...props} onSessionChange={change}/>}</>}
