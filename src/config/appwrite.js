import 'react-native-url-polyfill/auto';
import {Client,Account,ID,Functions,ExecutionMethod} from 'react-native-appwrite';
import {createAuthService} from '../features/auth/auth-core';
import {decodeWorkspaceExecution} from '../features/auth/offline-account';
// Public client configuration, no API keys or privileged services.
let service, profileService;
export function getAuthService() {
  if(!service) {
    const client=new Client().setEndpoint("https://syd.cloud.appwrite.io/v1").setProject('tisvike').setPlatform("com.tisvike.uipreview");
    service=createAuthService(new Account(client),()=>ID.unique());
    const functions=new Functions(client);
    profileService={run:async(op,fields={})=>{
      const body=op==='get'?{op}:{op,role:fields.role,phone:fields.phone,region:fields.region};
      const execution=await functions.createExecution({functionId:'tisvike-core',body:JSON.stringify(body),async:false,method:ExecutionMethod.POST});
      return decodeWorkspaceExecution(execution);
    }};
  }
  return service;
}

export function getProfileService(){getAuthService();return profileService;}
