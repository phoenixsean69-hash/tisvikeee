import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {getProfileService} from '../../config/appwrite';
import {validateProfileReply,validDetails} from './profile-core';
const empty={owner:null,status:'idle',profile:null,message:''};
export default function useMobileRole(account){
 const owner=account.status==='signedIn'?account.user?.id:null;
 const [state,setState]=useState(empty);
 const generation=useRef(0),lock=useRef(null),currentOwner=useRef(owner);currentOwner.current=owner;
 async function run(op='get',fields={}){
  if(!owner||currentOwner.current!==owner||lock.current===owner)return false;
  if(op==='enroll'&&!validDetails(fields.role,fields.phone,fields.region)){setState({owner,status:'missing',profile:null,message:'Enter a +263 phone number and region for a driver.'});return false;}
  const token=++generation.current;lock.current=owner;
  const live=()=>generation.current===token&&currentOwner.current===owner;
  setState({owner,status:'checking',profile:null,message:''});
  try{
   const result=await getProfileService().run(op,fields);
   const profile=validateProfileReply(result,owner);
   if(live())setState({owner,status:profile?'ready':'missing',profile,message:''});return !!profile;
  }catch(_){if(live())setState({owner,status:'unknown',profile:null,message:'Could not confirm your account type. Reconnect and retry before submitting again.'});return false;}
  finally{if(generation.current===token)lock.current=null;}
 }
 useEffect(()=>{generation.current++;lock.current=null;setState(empty);if(owner)run();return()=>{generation.current++;lock.current=null;};},[owner]);
 useEffect(()=>{if(!owner)return;const sub=AppState.addEventListener('change',s=>{if(s==='active')run();});return()=>sub.remove();},[owner]);
 return {...(state.owner===owner?state:empty),run};
}
