import React from 'react';
import {View} from 'react-native';
import {Card,Label,Action,ScreenHeading,Icon} from '../components/UI';
import TrustedPeople from './TrustedPeople';
import TrustedWays from './TrustedWays';
import TrustedAlerts from './TrustedAlerts';
export default function TrustedWorkspace({c,account,tab,onNavigate}){
 if(tab==='people')return <TrustedPeople key={account.user?.id} c={c} account={account} role="trusted_user"/>;
 if(tab==='ways')return <TrustedWays key={account.user?.id} c={c} account={account} onNavigate={onNavigate}/>;
 if(tab==='alerts')return <TrustedAlerts key={account.user?.id} c={c} account={account}/>;
 return <View><ScreenHeading c={c} eyebrow="TRUSTED USER" title={account.user?.name?'Welcome, '+account.user.name.split(' ')[0]:'Welcome'} subtitle="Stay connected with people who choose to trust you."/><Card c={c} style={{marginBottom:14}}><Icon name="shield" size={38} color={c.blue}/><Label color={c.ink} size={20} weight="800" style={{marginTop:12}}>Your trusted relationships</Label><Label color={c.muted} size={14} style={{lineHeight:21,marginVertical:12}}>Share your Secret ID, review invitations and manage who you are connected to. You only see information that is authorised for your account.</Label><Action c={c} title="Manage people" icon="user" onPress={()=>onNavigate('people')}/></Card><Action c={c} title="Ways" hint="Monitor accepted linked rides" icon="route" tone="outline" onPress={()=>onNavigate('ways')}/><Action c={c} title="Alerts" hint="Completed journey reports" icon="warning" tone="outline" onPress={()=>onNavigate('alerts')}/><Action c={c} title="Safe Now" hint="Your personal emergency tools" icon="shield" tone="outline" onPress={()=>onNavigate('sos')}/></View>;
}
