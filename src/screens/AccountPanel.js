import React,{useState,useEffect} from 'react';
import {View,TextInput,Platform} from 'react-native';
import {Card,Label,Action} from '../components/UI';

function Input({c,label,value,onChangeText,secret=false,email=false,registration=false,disabled=false}) {
  return <View style={{marginBottom:12}}>
    <Label color={c.muted} size={12} weight="700" style={{marginBottom:6}}>{label}</Label>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} editable={!disabled}
      secureTextEntry={secret} autoCapitalize={secret||email?'none':'words'} autoCorrect={!secret&&!email}
      keyboardType={email?'email-address':'default'} autoComplete={secret?(registration?'new-password':'current-password'):email?'email':'name'}
      style={{borderColor:c.border,borderWidth:1,borderRadius:9,minHeight:48,paddingHorizontal:12,color:c.ink,backgroundColor:c.canvas,fontFamily:Platform.OS==='android'?'sans-serif':undefined,fontSize:15}}/>
  </View>;
}
export default function AccountPanel({c,account}) {
  const [registration,setRegistration]=useState(false),[email,setEmail]=useState(''),[name,setName]=useState(''),[password,setPassword]=useState('');
  useEffect(()=>{if(account.status==='signedIn'){setPassword('');setEmail('');setName('');setRegistration(false);}},[account.status]);
  async function submit() {
    const p=password;setPassword('');
    const ok=await account.run(registration?'register':'signIn',{name,email,password:p});
    if(ok&&registration)setRegistration(false);
  }
  return <Card c={c} style={{marginBottom:16}}>
    <Label color={c.ink} size={19} weight="800">Tisvike account</Label>
    <Label color={c.muted} size={13} style={{marginVertical:8,lineHeight:19}}>Your account details. Driver verification is separate.</Label>
    {['signedIn','cached'].includes(account.status)?<>
      <Label color={c.blue} size={16} weight="800">{account.user.name||'Signed in'}</Label>
      <Label color={c.muted} size={13} style={{marginVertical:5}}>{account.status==='cached'?'Saved account (offline access)':account.user.email}</Label>
      <Label color={c.muted} size={13} style={{marginBottom:12}}>{account.user.emailVerified?'Email verified':'Email not yet verified'}</Label>
      <Action c={c} title="Sign out" tone="outline" onPress={()=>account.run('signOut')} disabled={account.busy}/>
    </>:account.status==='signedOut'?<>
      {registration?<Input c={c} label="Full name" value={name} onChangeText={setName}/>:null}
      <Input c={c} label="Email" email value={email} onChangeText={setEmail}/>
      <Input c={c} label="Password" secret registration={registration} value={password} onChangeText={setPassword}/>
      <Action c={c} title={registration?'Create account':'Sign in'} onPress={submit}/>
      <Action c={c} title={registration?'Already have an account? Sign in':'Create an account'} tone="outline" onPress={()=>{setRegistration(!registration);setPassword('');}}/>
    </>:<>
      <Label color={c.muted} size={14} style={{marginVertical:8}}>{account.busy||account.status==='checking'?'Checking account...':'Account connection unavailable'}</Label>
      <Action c={c} title="Retry account connection" tone="outline" disabled={account.busy} onPress={()=>account.run('refresh')}/>
      {account.status==='unknown'?<Action c={c} title="Retry sign out" tone="outline" disabled={account.busy} onPress={()=>account.run('signOut')}/>:null}
    </>}
    {account.message?<Label color={c.ink} size={13} style={{marginVertical:8,lineHeight:19}}>{account.message}</Label>:null}
    <Label color={c.muted} size={12} style={{lineHeight:18}}>Your trusted contacts, safety settings and local journeys remain on this device, even when signed out. They are not synced to your account. Use a personal device.</Label>
  </Card>;
}
