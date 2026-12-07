import React,{useState} from 'react';
import {View} from 'react-native';
import {PlatformAlert} from '../services/platform-alert';
import {Card,Label,Action,Field,Icon} from '../components/UI';
export default function RolePanel({c,account,role}){
 const [choice,setChoice]=useState(''),[phone,setPhone]=useState('+263'),[region,setRegion]=useState('');
 if(!['signedIn','cached'].includes(account.status))return null;
 const p=role.profile;
 if(['ready','cached'].includes(role.status)&&p)return <Card c={c} style={{marginBottom:12}}><Label color={c.blue} size={18} weight="900">{p.role==='driver'?'Driver account':p.role==='trusted_user'?'Trusted User account':'General user account'}</Label><Label color={c.muted} size={13} style={{marginVertical:8}}>{p.accountStatus==='suspended'?'Account suspended. Personal safety tools remain available.':p.role==='driver'?'Driver enrollment and verification are still required.':'Your account type is saved.'}</Label><Action c={c} title="Refresh account status" tone="outline" onPress={()=>role.run()}/></Card>;
 if(role.status!=='missing')return <Card c={c} style={{marginBottom:12}}><Label color={c.ink} size={18} weight="800">{role.status==='unknown'?'Account type unavailable':'Checking account type...'}</Label><Label color={c.muted} size={13} style={{marginVertical:8}}>{role.message||'Personal safety is still available.'}</Label><Action c={c} title="Retry" tone="outline" disabled={role.status==='checking'} onPress={()=>role.run()}/></Card>;
 const submit=()=>PlatformAlert.alert('Confirm account type',`You are registering as a ${choice==='driver'?'driver':choice==='trusted_user'?'trusted user':'general user'}. This cannot be changed from the app.`,[{text:'Cancel',style:'cancel'},{text:'Confirm',onPress:()=>role.run('enroll',{role:choice,phone,region})}]);
 return <Card c={c} style={{marginBottom:16}}><Label color={c.ink} size={24} weight="900">How will you use Tisvike?</Label><Label color={c.muted} size={14} style={{marginVertical:10}}>Choose once. Your account type follows you when you sign in on another device.</Label>
 <Action c={c} title="General user" hint="Travel and personal safety" icon="user" tone={choice==='user'?'blue':'outline'} onPress={()=>setChoice('user')}/>
 <Action c={c} title="Driver" hint="Driver registration and ride management" icon="car" tone={choice==='driver'?'orange':'outline'} onPress={()=>setChoice('driver')}/>
 <Action c={c} title="Trusted User" hint="Accept invitations and manage trusted relationships" icon="shield" tone={choice==='trusted_user'?'blue':'outline'} onPress={()=>setChoice('trusted_user')}/>
 {choice?<View><Field c={c} label="Mobile number (+263)" value={phone} onChangeText={setPhone} keyboardType="phone-pad"/><Field c={c} label={choice==='driver'?'Town / region (required)':'Town / region (optional)'} value={region} onChangeText={setRegion}/><Label color={c.muted} size={12} style={{marginBottom:10}}>Choosing Driver does not grant verification or ride eligibility.</Label><Action c={c} title="Finish registration" icon="check" onPress={submit}/></View>:null}
 {role.message?<Label color={c.orange} size={13}>{role.message}</Label>:null}</Card>;
}
