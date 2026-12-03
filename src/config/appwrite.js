import 'react-native-url-polyfill/auto';
import {Client,Account,ID} from 'react-native-appwrite';
import {createAuthService} from '../features/auth/auth-core';
// Public client configuration, no API keys or privileged services.
let service;
export function getAuthService() {
  if(!service) {
    const client=new Client().setEndpoint("https://syd.cloud.appwrite.io/v1").setProject('tisvike').setPlatform("com.tisvike.uipreview");
    service=createAuthService(new Account(client),()=>ID.unique());
  }
  return service;
}
