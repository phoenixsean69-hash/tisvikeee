import 'react-native-url-polyfill/auto';
import {Client,Account,ID,Functions,ExecutionMethod,Realtime,Channel} from 'react-native-appwrite';
import {createAuthService} from '../features/auth/auth-core';
import {decodeWorkspaceExecution} from '../features/auth/offline-account';
// Public client configuration, no API keys or privileged services.
let service, profileService, regionalRegistrationService, availabilityService, trustedRealtimeClient;
const M07_MESSAGES={"regional_permissions_not_ready":"Regional security cutover not completed. Nothing was sent.","active_driver_required":"Sign in with an active driver account.","profile_town_mismatch":"Choose the town on your driver profile.","no_town_verifier":"No authorized verifier is available in this town. Your application has not been sent.","pickup_point_not_found":"Choose an active pickup point in your town. Return to Vehicle details and refresh the list.","driver_already_registered":"A driver or plate already exists in the registry.","invalid_fields":"Check all registration fields.","invalid_evidence":"Check the five distinct, readable identity photographs.","evidence_too_large":"The evidence exceeds the pilot upload limit. Retake smaller photos.","evidence_upload_failed":"Evidence transfer incomplete. Keep the form open and retry.","evidence_conflict":"Evidence conflict. Contact support without sending documents externally.","assignment_changed":"Verifier assignment changed. Retry.","access_denied":"You are not the assigned reviewer.","already_reviewed":"Already reviewed. Refresh the queue.","review_attestation_required":"Complete the evidence comparison checklist.","incomplete_evidence":"All five evidence photographs and the PDF are required.","review_not_confirmed":"Review could not be confirmed. Refresh before retrying.","submission_not_confirmed":"Submission could not be confirmed. Use Check status before retrying."};
async function regionalRun(functions,input){const result=await functions.createExecution({functionId:'tisvike-core',body:JSON.stringify(input),async:false,method:ExecutionMethod.POST});let value;try{value=JSON.parse(result.responseBody||'');}catch{throw Error('Registration service unavailable. Keep the form open and check status before retrying.');}if(result.status!=='completed'||result.responseStatusCode!==200||value?.ok!==true)throw Error(M07_MESSAGES[value?.error]||'Registration service unavailable. Check status before retrying.');return value;}
export function getAuthService() {
  if(!service) {
    const client=new Client().setEndpoint("https://syd.cloud.appwrite.io/v1").setProject('tisvike').setPlatform("com.tisvike.uipreview");
    trustedRealtimeClient=client;
    service=createAuthService(new Account(client),()=>ID.unique());
    const functions=new Functions(client);
    availabilityService={run:async(input)=>{const e=await functions.createExecution({functionId:'tisvike-core',body:JSON.stringify(input),async:false,method:ExecutionMethod.POST});let r;try{r=JSON.parse(e.responseBody||'');}catch{throw Error('availability_service_unavailable');}if(e.status!=='completed'||e.responseStatusCode!==200||r?.ok!==true)throw Error(r?.error||'availability_service_unavailable');return r;}};
    regionalRegistrationService={run:input=>regionalRun(functions,input)};
    profileService={run:async(op,fields={})=>{
      const body=op==='get'?{op}:{op,role:fields.role,phone:fields.phone,region:fields.region};
      const execution=await functions.createExecution({functionId:'tisvike-core',body:JSON.stringify(body),async:false,method:ExecutionMethod.POST});
      return decodeWorkspaceExecution(execution);
    }};
  }
  return service;
}

export function getProfileService(){getAuthService();return profileService;}

export function getRegionalRegistrationService(){getAuthService();return regionalRegistrationService;}

export function getAvailabilityService(){getAuthService();return availabilityService;}


// TU07_REALTIME: a separate subscription for the active People screen; no privileged credentials.
export function watchTrustedChanges(owner,onChange,onUnavailable,table='trusted_signals'){
  getAuthService();
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(owner||'')){onUnavailable();return ()=>{};}
  const realtime=new Realtime(trustedRealtimeClient);
  let closed=false;
  const notify=()=>{if(!closed)onChange();};
  const error=()=>{if(!closed)onUnavailable();};
  realtime.onOpen(notify);realtime.onError(error);realtime.onClose(error);
  const channel=Channel.tablesdb('tisvike').table(['ways_signals','ride_signals'].includes(table)?table:'trusted_signals').row(owner);
  Promise.resolve().then(()=>closed?null:realtime.subscribe(channel,event=>{
    if(!closed&&event?.payload?.$id===owner)notify();
  })).then(subscription=>{if(!subscription)return;if(closed)subscription.close().catch(()=>{});else notify();}).catch(error);
  return ()=>{closed=true;realtime.disconnect().catch(()=>{});};
}
