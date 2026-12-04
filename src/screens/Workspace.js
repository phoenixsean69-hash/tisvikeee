import React from 'react';
import {View} from 'react-native';
import {Label, Action, Card, ScreenHeading, SectionLabel, ToolRow} from '../components/UI';

function formatTime(value) { const d=new Date(value);return Number.isNaN(d.getTime())?'Time unavailable':d.toLocaleString(); }
export function Journeys({c,mode,model,onRide}) {
  const entries=Array.isArray(model.checkIns)?model.checkIns:[];
  return <View><ScreenHeading c={c} eyebrow="PERSONAL SAFETY" title="My journeys" subtitle="Your on-device journey and safety check-ins."/>
    <Card c={c} style={{marginBottom:14}}><Label color={c.ink} size={18} weight="800">{model.trip?model.trip.destination:'No active local journey'}</Label>
    <Label color={c.muted} size={13} style={{marginTop:8,marginBottom:12,lineHeight:19}}>{model.trip?'Started '+formatTime(model.trip.startedAt)+'. Driver confirmation is separate.':'Plan a pickup using your existing trusted driver tools.'}</Label>
    <Action c={c} title={model.trip?'Open local journey':'Plan a pickup'} tone="outline" icon="car" onPress={onRide}/></Card>
    <SectionLabel c={c} title="Saved safety check-ins"/>
    {!entries.length?<Card c={c}><Label color={c.muted}>No check-ins saved on this device.</Label></Card>:entries.map((entry,i)=><Card c={c} key={entry.at+'-'+i} style={{marginBottom:8}}><Label color={c.ink} size={16} weight="700">{entry.destination}</Label><Label color={c.muted} size={12} style={{marginTop:5}}>{formatTime(entry.at)}</Label></Card>)}
    <Label color={c.muted} size={12} style={{marginTop:10,lineHeight:18}}>These are personal safety check-ins, not verified completed rides or server records.</Label>
  </View>;
}
