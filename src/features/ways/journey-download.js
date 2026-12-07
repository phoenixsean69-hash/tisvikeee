import {Platform} from 'react-native';
import * as FS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {getAvailabilityService} from '../../config/appwrite';
export async function downloadJourneyReport(owner,requestId,stillCurrent=()=>true,exportCopy=false){
 const r=await getAvailabilityService().run({op:'report.get',requestId});const filename='TISVIKE-Journey-'+requestId+'.pdf';
 if(!stillCurrent())throw Error('Account changed');if(r.filename!==filename||typeof r.base64!=='string'||!r.base64.startsWith('JVBERi0')||r.base64.length>2000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(r.base64))throw Error('Invalid report');
 if(Platform.OS==='web'){const bytes=Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return 'Browser download requested.';}
 if(!FS.documentDirectory||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(owner))throw Error('Private storage unavailable');const dir=FS.documentDirectory+'journey-reports/'+owner+'/';await FS.makeDirectoryAsync(dir,{intermediates:true});if(!stillCurrent())throw Error('Account changed');const uri=dir+filename;await FS.writeAsStringAsync(uri,r.base64,{encoding:FS.EncodingType.Base64});const check=await FS.readAsStringAsync(uri,{encoding:FS.EncodingType.Base64});if(check.replace(/\s/g,'')!==r.base64)throw Error('Saved PDF could not be verified');if(!stillCurrent())throw Error('Account changed');if(exportCopy&&await Sharing.isAvailableAsync())await Sharing.shareAsync(uri,{mimeType:'application/pdf',dialogTitle:'Export journey report',UTI:'com.adobe.pdf'});return 'PDF saved in Tisvike. Open My Trips or Alerts to export a copy.';
}
