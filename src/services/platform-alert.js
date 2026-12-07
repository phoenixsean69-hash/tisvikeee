import {Alert,Platform} from 'react-native';
// Keep the native confirmation UX; react-native-web Alert is a no-op.
export function createPlatformAlert(platform,nativeAlert,browser){
 return {alert(title,message,buttons,options){
  if(platform!=='web')return nativeAlert.alert(title,message,buttons,options);
  const text=[title,message].filter(Boolean).join('\n\n');
  const actions=buttons||[];
  if(actions.length<=1){browser.alert(text);actions[0]?.onPress?.();return;}
  const cancel=actions.find(b=>b.style==='cancel');
  const positive=actions.filter(b=>b.style!=='cancel');
  // Never silently choose among multiple destructive or non-cancel actions.
  if(actions.length!==2||!cancel||positive.length!==1)throw Error('Unsupported web confirmation');
  if(browser.confirm(text))positive[0].onPress?.();else cancel.onPress?.();
 }};
}
export const PlatformAlert=createPlatformAlert(Platform.OS,Alert,globalThis);
