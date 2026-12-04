import {useState,useRef,useEffect} from 'react';
import {getAuthService} from '../../config/appwrite';
import {validCredentials,authDiagnostic} from './auth-core';

export default function useMobileAccount() {
  const [state,setState]=useState({status:'checking',user:null,message:'',busy:false});
  const locked=useRef(false), alive=useRef(true);
  const put=(next)=>{if(alive.current)setState(next);};
  async function run(kind,fields={}) {
    if(locked.current) return false;
    const name=String(fields.name||'').trim(),email=String(fields.email||'').trim(),password=fields.password||'';
    if((kind==='signIn'||kind==='register')&&!validCredentials(email,password,name,kind==='register')) {
      if(alive.current)setState(s=>({...s,message:'Enter a valid email, a password of 8-256 characters and a name when registering.'}));return false;
    }
    locked.current=true;
    put({status:'checking',user:null,busy:true,message:''});
    try {
      const api=getAuthService();
      let user=null,message='';
      if(kind==='signIn'||kind==='register') {
        // Do not create or replace an existing session implicitly.
        user=await api.current();
        if(user) {put({status:'signedIn',user,busy:false,message:'An account is already signed in. Sign out before switching.'});return false;}
        if(kind==='register') {
          await api.register(name,email,password);
          try {user=await api.signIn(email,password);} catch(e) {put({status:'unknown',user:null,busy:false,message:'Account created. Reconnect, then sign in; do not register again. ('+authDiagnostic(e)+')'});return false;}
        } else user=await api.signIn(email,password);
      } else if(kind==='signOut') {
        await api.signOut();message='Signed out. Your on-device safety settings have been retained.';
      } else user=await api.current();
      put({status:user?'signedIn':'signedOut',user,message,busy:false});return true;
    } catch(e) {
      // Fail closed on unknown network/server state. Never grant an offline authenticated role.
      const message=kind==='signOut'?'Sign-out could not be confirmed. Reconnect and retry.':kind==='register'?'Registration could not be confirmed. Try signing in before registering again.':kind==='signIn'?'Sign-in could not be confirmed. Check credentials, connection and project configuration.':'Account status could not be confirmed. Check your internet connection and retry.';
      put({status:'unknown',user:null,busy:false,message:message+' ('+authDiagnostic(e)+')'});return false;
    } finally {locked.current=false;}
  }
  useEffect(()=>{alive.current=true;run('refresh');return()=>{alive.current=false;};},[]);
  return {...state,run};
}
