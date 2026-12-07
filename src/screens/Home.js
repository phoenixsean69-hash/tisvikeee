// U01_USER_MODE_CLEANUP
import React from 'react';
import { View, Pressable } from 'react-native';
import { Label, Action, Card, SectionLabel, Icon } from '../components/UI';
export default function Home({c,safetyLocation,voiceSetup,trip,onRide,onSOS,onTrusted,onContacts,onCheckIn,onTool}) {
  const tiles=[['car','Safe Ride','Arrange a safe pickup',onRide],['shield','Safe Now','Emergency help',onSOS],['mic','Voice commands','Tap to speak',()=>onTool('voice')],['pin','Location sharing','Share with someone you trust',()=>onTool('location')],['clock','Drinking Timer','Set a reminder',()=>onTool('timer')],['book','Smart Facts','Responsible drinking',()=>onTool('facts')],['lock','Lock-screen safety','Set up safety shortcuts',()=>onTool('lock')],['grid','More tools','Shake, fall and SMS',()=>onTool('tools')]];
  return <View>
    <Label color={c.orange} size={12} weight="800" style={{marginBottom:8}}>YOUR SAFE WAY HOME</Label>
    <Label color={c.ink} size={32} weight="900" style={{lineHeight:38}}>Get home safely.</Label>
    <Label color={c.muted} size={15} style={{marginTop:8,lineHeight:22,marginBottom:22}}>Plan your ride. Stay connected. Get home safely.</Label>
    {/* LOCKED_SAFETY_LOCATION_V1 */}
    {safetyLocation}
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>{tiles.map(([icon,title,sub,go],i)=><Pressable key={title} onPress={go} accessibilityRole="button" accessibilityLabel={title} style={({pressed})=>({width:'48%',flexGrow:1,minHeight:117,borderRadius:16,backgroundColor:i===0?c.blue:i===1?c.redSoft:c.surface,borderWidth:1,borderColor:i===0?c.blue:i===1?'#EDB9C3':c.border,padding:15,opacity:pressed ? .78 : 1})}><Icon name={icon} size={29} color={i===0?c.trueWhite:i===1?c.red:c.orange}/><Label color={i===0?c.trueWhite:c.ink} size={17} weight="800" style={{marginTop:11}}>{title}</Label><Label color={i===0?c.trueWhite:c.muted} size={12} style={{marginTop:4,lineHeight:17}}>{sub}</Label></Pressable>)}</View>
    {voiceSetup}
    {trip?<View style={{marginTop:16}}><Card c={c} bg={c.orangeSoft}><Label color={c.orange} size={11} weight="800">JOURNEY IN PROGRESS</Label><Label color={c.ink} size={20} weight="800" style={{marginTop:7}}>{trip.destination}</Label><Label color={c.muted} size={12} style={{marginTop:5,marginBottom:12}}>Confirm your pickup directly with your driver.</Label><Action c={c} title="Open journey" height={54} onPress={onRide} style={{marginBottom:0}}/></Card></View>:null}
    <SectionLabel c={c} title="Your people"/>
    <Action c={c} title="Trusted driver" hint="Ask someone you know for a pickup" tone="outline" icon="car" badge=">" height={66} onPress={onTrusted}/>
    <Action c={c} title="Trusted contacts" tone="outline" icon="user" badge=">" height={55} onPress={onContacts}/>
    {trip?<Action c={c} title="I'm safe" tone="outline" icon="check" height={55} onPress={onCheckIn}/>:null}
    <Label color={c.muted} size={12} style={{marginTop:9,lineHeight:18}}>Confirm your ride before travelling. Emergency response and message delivery are not guaranteed.</Label>
  </View>;
}
