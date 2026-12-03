import React from 'react';
import {View} from 'react-native';
import {Label, Action, Card, ScreenHeading, SectionLabel, ToolRow} from '../components/UI';

export function WorkspaceSettings({c,mode,onSwitch}) {
  return <Card c={c} style={{marginBottom:16}}>
    <Label c={c} color={c.ink} size={18} weight="800">App workspace</Label>
    <Label color={c.muted} size={13} style={{marginTop:6,lineHeight:19,marginBottom:12}}>{mode==='driver'?'Driver workspace preview. This does not register or verify you.':'General user. Personal safety tools are available without an account.'}</Label>
    <Action c={c} title={mode==='driver'?'Switch to general user':'Explore driver workspace'} tone="outline" icon={mode==='driver'?'user':'car'} onPress={()=>onSwitch(mode==='driver'?'user':'driver')}/>
  </Card>;
}

export function DriverHome({c,onNavigate,onTool,onSwitch,account}) {
  return <View>
    <ScreenHeading c={c} eyebrow="DRIVER WORKSPACE - PREVIEW" title="Driver dashboard" subtitle="Prepare for your Tisvike driver account."/>
    <Card c={c} style={{marginBottom:12}}>
      <Label color={c.ink} size={18} weight="800">Driver registration</Label>
      <Label color={c.orange} size={13} weight="700" style={{marginTop:8}}>{account?.status==='signedIn'?'Account signed in - driver enrollment pending':'Account not connected'}</Label>
      <Label color={c.muted} size={14} style={{marginTop:8,lineHeight:20}}>Driver enrollment and identity submission are not yet connected. Signing in does not grant driver privileges.</Label>
    </Card>
    <Card c={c} style={{marginBottom:12}}>
      <Label color={c.ink} size={18} weight="800">Availability</Label>
      <Label color={c.muted} size={14} style={{marginTop:8,lineHeight:20}}>Unavailable. An authorized driver account and confirmed operational eligibility are required.</Label>
    </Card>
    <Action c={c} title="Open account and profile" tone="outline" icon="user" onPress={()=>onNavigate('profile')}/>
    <SectionLabel c={c} title="Driver workspace"/>
    <ToolRow c={c} icon="message" title="Ride requests" description="Connection required" onPress={()=>onNavigate('requests')}/>
    <ToolRow c={c} icon="route" title="Driver trips" description="No connected trip service" onPress={()=>onNavigate('trips')}/>
    <SectionLabel c={c} title="Your personal safety"/>
    <ToolRow c={c} icon="shield" title="Safe Now" description="Existing emergency tools" onPress={()=>onNavigate('sos')}/>
    <ToolRow c={c} icon="grid" title="Safety tools" description="Motion, trusted contacts and reminders" onPress={()=>onTool('tools')}/>
    <Action c={c} title="Switch to general user" tone="outline" icon="user" onPress={()=>onSwitch('user')}/>
  </View>;
}

export function DriverRequests({c,onProfile}) {
  return <View><ScreenHeading c={c} eyebrow="DRIVER WORKSPACE" title="Ride requests" subtitle="Requests will appear after account and dispatch integration."/>
    <Card c={c}><Label color={c.ink} size={18} weight="800">Not connected</Label><Label color={c.muted} size={14} style={{marginTop:9,lineHeight:21}}>No request data has been fetched. This is not a live empty queue. A verified and eligible driver account will be required.</Label></Card>
    <View style={{marginTop:14}}><Action c={c} title="Open profile" tone="outline" icon="user" onPress={onProfile}/></View>
  </View>;
}

function formatTime(value) { const d=new Date(value);return Number.isNaN(d.getTime())?'Time unavailable':d.toLocaleString(); }
export function Journeys({c,mode,model,onRide,onSwitch}) {
  if(mode==='driver') return <View><ScreenHeading c={c} eyebrow="DRIVER WORKSPACE" title="Driver trips" subtitle="Work journeys are separate from personal safety journeys."/>
    <Card c={c}><Label color={c.ink} size={18} weight="800">Trip service not connected</Label><Label color={c.muted} size={14} style={{marginTop:8,lineHeight:21}}>No driver trip history has been fetched. Your local personal journeys remain available in general user mode.</Label></Card>
    <View style={{marginTop:14}}><Action c={c} title="Switch to general user" tone="outline" icon="user" onPress={()=>onSwitch('user')}/></View></View>;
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
