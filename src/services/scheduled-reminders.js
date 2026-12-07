import {Platform,PermissionsAndroid} from 'react-native';
import {requireOptionalNativeModule} from 'expo-modules-core';
import {reminderSnapshot} from './scheduled-reminders-core.mjs';
const native=Platform.OS==='android'?requireOptionalNativeModule('TisvikeSafety'):null;
export const reminderSupported=()=>typeof native?.bindScheduledReminders==='function'&&typeof native?.replaceScheduledReminders==='function';
export function bindScheduledReminders(owner,role){return reminderSupported()?native.bindScheduledReminders(role==='driver'&&typeof owner==='string'?owner:''):false;}
// Never replace a stored snapshot on fetch failure or with partial pagination.
export function syncScheduledReminders(owner,rides,isCurrent){if(!reminderSupported()||typeof isCurrent!=='function'||!isCurrent())return {supported:false};const rows=reminderSnapshot(owner,rides);return JSON.parse(native.replaceScheduledReminders(owner,JSON.stringify(rows)));}
export async function requestReminderPermission(){if(Platform.OS!=='android')return false;if(Number(Platform.Version)<33)return true;return await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)===PermissionsAndroid.RESULTS.GRANTED;}
