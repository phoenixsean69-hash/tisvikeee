import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getAuthService,getProfileService} from '../../config/appwrite';
import {validCredentials,authDiagnostic} from './auth-core';
import {validateProfileReply,validDetails} from './profile-core';
import {createWorkspaceController} from './offline-account';
export default function useMobileAccount(){
 const ref=useRef(null);
 if(!ref.current)ref.current=createWorkspaceController({storage:AsyncStorage,auth:getAuthService,profile:getProfileService,validateProfile:validateProfileReply,validCredentials,validDetails,diagnostic:authDiagnostic});
 const ctl=ref.current;const [state,setState]=useState(ctl.getState);
 useEffect(()=>{
  const unsub=ctl.subscribe(setState);setState(ctl.getState());ctl.start();
  const sub=AppState.addEventListener('change',s=>{if(s==='active')ctl.refresh();});
  const interval=setInterval(()=>{if(AppState.currentState==='active'&&(['cached','signedIn','unknown'].includes(ctl.getState().status)||ctl.hasPendingSignOut()))ctl.refresh();},60000);
  return()=>{unsub();sub.remove();clearInterval(interval);};
 },[ctl]);
 return {...state,run:ctl.run,role:{...state.role,run:(op='get',fields={})=>op==='enroll'?ctl.run('enroll',fields):ctl.refresh()}};
}
