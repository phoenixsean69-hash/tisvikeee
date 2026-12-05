import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getAuthService,getProfileService} from '../../config/appwrite';
import {validCredentials,authDiagnostic} from './auth-core';
import {validateProfileReply,validDetails} from './profile-core';
import {createWorkspaceController} from './offline-account';
import {syncRegistrationCacheOwner} from './registration-cache';
import {syncActivityOwner} from './activity-cache';
import {syncVehicleOwner} from './vehicle-cache';
// M11B_ACTIVITY
// M10_REGISTRATION_CACHE
export default function useMobileAccount(){
 const ref=useRef(null);
 if(!ref.current)ref.current=createWorkspaceController({storage:AsyncStorage,auth:getAuthService,profile:getProfileService,validateProfile:validateProfileReply,validCredentials,validDetails,diagnostic:authDiagnostic});
 const ctl=ref.current;const [state,setState]=useState(ctl.getState);
 useEffect(()=>{
  const publish=next=>{syncRegistrationCacheOwner(next);syncActivityOwner(next);syncVehicleOwner(next);setState(next);};
  const unsub=ctl.subscribe(publish);publish(ctl.getState());ctl.start();
  const sub=AppState.addEventListener('change',s=>{if(s==='active')ctl.refresh();});
  const interval=setInterval(()=>{if(AppState.currentState==='active'&&((ctl.getState().role?.profile?.role!=='driver'&&['cached','signedIn','unknown'].includes(ctl.getState().status))||ctl.hasPendingSignOut()))ctl.refresh();},60000);
  return()=>{unsub();sub.remove();clearInterval(interval);};
 },[ctl]);
 return {...state,run:ctl.run,role:{...state.role,run:(op='get',fields={})=>op==='enroll'?ctl.run('enroll',fields):ctl.refresh()}};
}
