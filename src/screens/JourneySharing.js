import React,{useEffect,useState} from 'react';
import {View} from 'react-native';
import {Action,Card,Label,Choice} from '../components/UI';
import JourneyTransportPanel from './JourneyTransportPanel'; // TISVIKE_OFFLINE_JOURNEY_V1

// This private-pilot UI is deliberately separate from emergency SMS and GPS snapshots.
// Its parent is keyed by account and trip; hiding the UI must not unmount the relay.
export default function JourneySharing({c,contacts,visible,showShortcut,onOpen,notice}){
 const [contactId,setContactId]=useState(''),[sharing,setSharing]=useState(false);
 const contact=contacts.find(x=>x.id===contactId);
 useEffect(()=>{if(!contact){setContactId('');setSharing(false);}},[contact?.id]);
 return <>
   {!visible&&showShortcut&&sharing&&contact?<Card c={c} style={{marginTop:12}}><Label color={c.blue} size={14} weight="800">Journey sharing session open</Label><Label color={c.muted} size={12}>Sharing may continue while Android keeps the service alive.</Label><Action c={c} title="Manage journey sharing" tone="outline" onPress={onOpen}/></Card>:null}
   <View style={{display:visible?'flex':'none',marginTop:14}}>
     <Card c={c}>
       <Label color={c.ink} size={19} weight="800">Share this journey</Label>
       <Label color={c.muted} size={13} style={{marginVertical:8,lineHeight:19}}>Select a consenting trusted contact. SMS works without mobile data; the optional private link requires internet. Sharing stops after 30 minutes or when you stop it.</Label>
       {contacts.length?contacts.map(x=><Choice key={x.id} c={c} title={x.name} description="Trusted contact" selected={x.id===contactId} onPress={()=>{if(!sharing)setContactId(x.id);}}/>):<Label color={c.muted} size={13}>Save a trusted emergency contact in Profile first.</Label>}
       {sharing?<Label color={c.muted} size={12}>Stop the current session before changing recipients.</Label>:null}
     </Card>
     {contact?<JourneyTransportPanel key={contact.id+':'+contact.phone} c={c} contact={contact} onSessionChange={setSharing} notice={notice}/>:null}
   </View>
 </>;
}
