import {bindScheduledReminders} from './scheduled-reminders';
import {PermissionsAndroid,Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo-modules-core';
import {decodeScheduledInbox} from './scheduled-inbox-core.mjs';
import {scheduledSmsRequest,scheduledSmsReply} from './scheduled-sms.mjs';
import {openSms} from './device';
const native=Platform.OS==='android'?requireOptionalNativeModule('TisvikeSafety'):null;
export const scheduledInboxSupported=()=>['configureScheduledSmsInbox','scheduledSmsInbox','clearOtherScheduledSmsInbox'].every(k=>typeof native?.[k]==='function');
const valid=(owner,role)=>typeof owner==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(owner)&&['driver','user'].includes(role);
// Call from the authenticated account lifecycle, including sign-out, before exposing the inbox.
export function bindScheduledInbox(owner,role){bindScheduledReminders(owner,role);if(!scheduledInboxSupported())return false;return native.clearOtherScheduledSmsInbox(valid(owner,role)?owner:'',valid(owner,role)?role:'');}
export function readScheduledInbox(owner,role){if(!valid(owner,role)||!scheduledInboxSupported())return {enabled:false,items:[]};return decodeScheduledInbox(native.scheduledSmsInbox(owner,role),owner,role);}
// Only call after explicit opt-in; isCurrent must check the current authenticated account after permission prompts.
export async function enableScheduledInbox(owner,role,isCurrent){
 if(!valid(owner,role)||!scheduledInboxSupported()||typeof isCurrent!=='function'||!isCurrent())throw Error('Scheduled SMS inbox unavailable');
 const permission=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,{title:'Receive planned ride messages',message:'Tisvike stores only matching planned ride messages for this account. Enable for 24 hours.',buttonPositive:'Allow',buttonNegative:'Cancel'});
 if(permission!==PermissionsAndroid.RESULTS.GRANTED||!isCurrent())return false;
 if(Number(Platform.Version)>=33)await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
 if(!isCurrent())return false;
 return native.configureScheduledSmsInbox(owner,role,true);
}
export function disableScheduledInbox(owner,role){return valid(owner,role)&&scheduledInboxSupported()?native.configureScheduledSmsInbox(owner,role,false):false;}
// Explicit user action only. The composer result is NOT a delivery receipt.
export async function composeScheduledRequest(ride,driverPhone){return openSms([driverPhone],scheduledSmsRequest(ride));}
export async function composeScheduledReply(requestId,decision,peerPhone){return openSms([peerPhone],scheduledSmsReply(requestId,decision));}
