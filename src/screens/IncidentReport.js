import React,{useState} from 'react';
import {View,Alert} from 'react-native';
import {Action,Card,Choice,Field,Label,ScreenHeading} from '../components/UI';
import {shareText} from '../services/device';
const TYPES=['Driver conduct','Unsafe vehicle','Verification concern','Ride dispute','Privacy concern','Other'];
export default function IncidentReport({c,onBack,onHelp,notice}){
 const [type,setType]=useState(''),[reference,setReference]=useState(''),[details,setDetails]=useState('');
 const send=()=>Alert.alert('Share report privately?','Select an authorized Tisvike staff member. This opens your device sharing menu, not a submitted support ticket. If in danger, use Safe Now.',[{text:'Cancel',style:'cancel'},{text:'Continue',onPress:()=>shareText('TISVIKE incident report\nCategory: '+type+'\nReference: '+(reference.trim()||'Not provided')+'\nDetails: '+details.trim()).catch(e=>notice('Could not share',e.message))}]);
 return <View><Action c={c} title="Back" tone="outline" onPress={onBack}/><ScreenHeading c={c} title="Report a concern" subtitle="Driver complaints, incident escalation and privacy"/><Action c={c} title="Need immediate help?" tone="red" icon="shield" onPress={onHelp}/><Card c={c}>{TYPES.map(t=><Choice key={t} c={c} title={t} selected={type===t} onPress={()=>setType(t)}/>)}<Field c={c} label="Trip or driver reference (optional)" value={reference} onChangeText={v=>setReference(v.slice(0,100))}/><Field c={c} label="Describe what happened" value={details} onChangeText={v=>setDetails(v.slice(0,1200))}/><Label color={c.muted} size={12}>Do not include ID photos, passwords or private contact information. Reports are not stored or automatically sent by Tisvike.</Label></Card><Action c={c} title="Share report with staff" icon="message" disabled={!type||details.trim().length<10} onPress={send}/></View>;
}
