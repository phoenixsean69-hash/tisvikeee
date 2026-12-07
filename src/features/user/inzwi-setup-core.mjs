export const SKIPPED='skipped-v1';
export function voiceSetupKey(owner){
 if(typeof owner!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(owner))return null;
 return '@tisvike/inzwi-setup-v1/'+owner;
}
export function setupState({supported,owner,stored,profile}){
 if(!supported||!voiceSetupKey(owner))return 'hidden';
 if(stored===SKIPPED||profile?.ready===true)return 'hidden';
 return 'offer';
}
