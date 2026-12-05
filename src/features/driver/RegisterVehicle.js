import React,{useEffect,useRef,useState} from 'react';
import {View,Image,Alert,Platform} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FS from 'expo-file-system/legacy';
import {Action,Card,Choice,Field,Icon,Label,ScreenHeading,SectionLabel,P} from './DriverUI';
import {EVIDENCE,CLASSES,FIELDS,normalizeRegistration,evidenceComplete} from './registration-core';
import {makeRegistrationPdf} from './registration-pdf';
import {getRegionalRegistrationService} from '../../config/appwrite';
const steps=['Vehicle details','Driver details','Identity evidence','Review & send'];
const init=account=>({displayName:account.user?.name||'',region:'',contact:'+263',nationalIdRef:'',licenceNumber:'',licenceClass:'',licenceExpiry:'',vehicle:'',vehicleColor:'',vehicleClass:'',plate:'',pickupPoint:''});
function safeRemove(uri){if(uri&&FS.cacheDirectory&&uri.startsWith(FS.cacheDirectory))FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});}
// DRIVER_VERIFIER_IMAGE_COMPAT_V1
// Limit both resolution and encoded size. Compression alone does not reduce pixel count.
async function prepareEvidencePhoto(asset,track,discard,stillActive){
 if(!asset?.uri||!Number.isFinite(asset.width)||!Number.isFinite(asset.height)||asset.width<=0||asset.height<=0)throw Error('Camera did not return valid image dimensions. Retake the photo.');
 const longest=Math.max(asset.width,asset.height);
 for(const [maxSide,compress] of [[2400,.82],[2400,.68],[2400,.52],[1800,.72],[1800,.52],[1400,.5]]){
  if(!stillActive())throw Error('Registration closed.');
  const target=Math.min(longest,maxSide);
  const actions=longest>target?[{resize:asset.width>=asset.height?{width:target}:{height:target}}]:[];
  const result=await ImageManipulator.manipulateAsync(asset.uri,actions,{compress,format:ImageManipulator.SaveFormat.JPEG,base64:true});
  if(result?.uri)track(result.uri);
  if(!stillActive()){if(result?.uri)discard(result.uri);throw Error('Registration closed.');}
  if(result?.uri&&result.width>0&&result.height>0&&Math.max(result.width,result.height)<=2400&&result.width*result.height<=12000000&&typeof result.base64==='string'&&result.base64.startsWith('/9j/')&&result.base64.length>100&&result.base64.length<=1500000)return result;
  if(result?.uri&&result.uri!==asset.uri)discard(result.uri);
 }
 throw Error('Could not prepare a compatible evidence photograph. Retake it with the document clearly visible.');
}
export default function RegisterVehicle({c,account,onBack,notice}){
 const [step,setStep]=useState(0),[data,setData]=useState(()=>init(account)),[images,setImages]=useState({}),[busy,setBusy]=useState(false),[file,setFile]=useState(null),[receipt,setReceipt]=useState(null);
 const [directory,setDirectory]=useState({status:'loading',points:[],region:'',error:''});const directoryRequest=useRef(0);
 // M08_PICKUP_SELECTOR
 const alive=useRef(true),lock=useRef(false),owned=useRef(new Set()),photos=useRef({});
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;for(const u of owned.current)safeRemove(u);owned.current.clear();photos.current={};};},[]);
 const set=(key,value)=>setData(v=>({...v,[key]:value}));
 const chosen=directory.points.find(p=>p.id===data.pickupPoint);
 const selectionReady=directory.status==='ready'&&!!chosen;
 async function loadPoints(){
  const token=++directoryRequest.current;
  setDirectory(v=>({...v,status:'loading',error:''}));
  try{const result=await getRegionalRegistrationService().run({op:'registration.pickupPoints'});
   if(typeof result.region!=='string'||!result.region.trim()||!Array.isArray(result.points)||result.points.some(p=>!p||typeof p.id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim())||new Set(result.points.map(p=>p.id)).size!==result.points.length)throw Error('Invalid pickup-point directory.');
   if(!alive.current||token!==directoryRequest.current)return;
   setDirectory({status:'ready',points:result.points,region:result.region,error:''});
   setData(v=>({...v,region:result.region,pickupPoint:result.points.some(p=>p.id===v.pickupPoint)?v.pickupPoint:''}));
  }catch(e){if(alive.current&&token===directoryRequest.current)setDirectory(v=>({...v,status:'error',points:[],error:'Could not load pickup points. Check your connection and retry.'}));}
 }
 useEffect(()=>{loadPoints();return()=>{directoryRequest.current++;};},[account.user?.id]);
 async function capture(key){
  if(lock.current)return;lock.current=true;setBusy(true);
  const temp=new Set();let retained=null;
  const track=u=>{if(u){owned.current.add(u);temp.add(u);}};
  const discard=u=>{safeRemove(u);owned.current.delete(u);temp.delete(u);};
  try{
   const perm=await ImagePicker.requestCameraPermissionsAsync();if(!perm.granted)throw Error('Camera permission is needed to capture identity evidence.');if(!alive.current)return;
   const r=await ImagePicker.launchCameraAsync({mediaTypes:['images'],base64:false,quality:1,exif:false,allowsEditing:false});if(r.canceled)return;
   const asset=r.assets?.[0];if(asset?.uri)track(asset.uri);if(!alive.current)return;
   const a=await prepareEvidencePhoto(asset,track,discard,()=>alive.current);if(!alive.current)return;
   if(Object.entries(photos.current).some(([k,x])=>k!==key&&x.base64===a.base64))throw Error('Each evidence page must use a different photo.');
   const old=photos.current[key];if(old?.uri&&old.uri!==a.uri)discard(old.uri);
   retained=a.uri;photos.current={...photos.current,[key]:{uri:a.uri,base64:a.base64}};setImages(photos.current);
  }catch(e){if(alive.current)notice('Photo not added',e.message);}
  finally{for(const u of temp)if(u!==retained||!alive.current)discard(u);lock.current=false;if(alive.current)setBusy(false);}
 }
 function clear(key){const old=photos.current[key];if(old?.uri)safeRemove(old.uri);const next={...photos.current};delete next[key];photos.current=next;setImages(next);}
 function advance(){try{if((step===0||step===1)&&!selectionReady)throw Error('Choose an active pickup point from the list.');if(step===0||step===1){const group=step===0?FIELDS.slice(7):FIELDS.slice(0,7);for(const [k,label,max] of group){if(!data[k]?.trim()||data[k].trim().length>max)throw Error('Complete '+label+'.');}if(step===1)normalizeRegistration(data);}if(step===2&&!evidenceComplete(images))throw Error('All five distinct photos are required.');setStep(s=>s+1);}catch(e){notice('Check your registration',e.message);}}
 // DRIVER_PDF_DOWNLOAD_V1
 async function exportPdf(){
  if(lock.current)return;
  lock.current=true;setBusy(true);let savedUri=null;
  try{
   if(Platform.OS!=='android')throw Error('Direct folder saving is currently supported on Android.');
   if(!selectionReady)throw Error('Choose an active pickup point before downloading.');
   const bytes=await makeRegistrationPdf({...data,pickupPoint:chosen.name},photos.current);
   if(!alive.current)return;
   const saf=FS.StorageAccessFramework;
   const permission=await saf.requestDirectoryPermissionsAsync();
   if(!permission.granted||!alive.current)return;
   const name='TISVIKE-registration-'+Date.now()+'.pdf';
   const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
   let b64='';
   for(let i=0;i<bytes.length;i+=3){const n=(bytes[i]<<16)|((bytes[i+1]||0)<<8)|(bytes[i+2]||0);b64+=alphabet[(n>>>18)&63]+alphabet[(n>>>12)&63]+(i+1<bytes.length?alphabet[(n>>>6)&63]:'=')+(i+2<bytes.length?alphabet[n&63]:'=');}
   savedUri=await saf.createFileAsync(permission.directoryUri,name,'application/pdf');
   if(!alive.current){await saf.deleteAsync(savedUri,{idempotent:true}).catch(()=>{});return;}
   await saf.writeAsStringAsync(savedUri,b64,{encoding:FS.EncodingType.Base64});
   const check=await saf.readAsStringAsync(savedUri,{encoding:FS.EncodingType.Base64});
   if(check.replace(/\s/g,'')!==b64)throw Error('Saved PDF could not be verified. Try another folder.');
   if(alive.current){setFile(name);notice('PDF downloaded',name+' was saved in the folder you selected. Open it in My Files. It has not been submitted for verification.');}
  }catch(e){if(savedUri)await FS.StorageAccessFramework.deleteAsync(savedUri,{idempotent:true}).catch(()=>{});if(alive.current)notice('Could not save registration PDF',e.message);}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 function confirmExport(){Alert.alert('Download registration PDF?','This PDF contains private identity evidence. Choose a private folder on your own device, such as Documents/TISVIKE. Saving a copy does not submit it for verification.',[{text:'Cancel',style:'cancel'},{text:'Choose folder',onPress:exportPdf}]);}
 // M07_REGIONAL_SEND
 async function checkStatus(){if(lock.current)return;lock.current=true;setBusy(true);try{const result=await getRegionalRegistrationService().run({op:'registration.status'});if(alive.current){setReceipt(result.receipt);notice('Registration status',result.receipt?result.receipt.state.replace('_',' ')+' · '+result.receipt.townId:'No confirmed mobile registration.');}}catch(e){if(alive.current)notice('Status unavailable',e.message);}finally{lock.current=false;if(alive.current)setBusy(false);}}
 async function sendRegistration(){if(lock.current)return;lock.current=true;setBusy(true);try{if(!selectionReady)throw Error('Choose an active pickup point before sending.');const fields=normalizeRegistration(data);if(!evidenceComplete(photos.current))throw Error('Capture all five distinct evidence photographs.');const evidencePayload=Object.fromEntries(EVIDENCE.map(([key])=>[key,photos.current[key].base64]));if(Object.values(evidencePayload).reduce((n,s)=>n+s.length,0)>5592408)throw Error('Evidence exceeds the 4 MiB pilot limit. Retake smaller photos.');const result=await getRegionalRegistrationService().run({op:'registration.send',fields,photos:evidencePayload});if(!result.receipt||!['pending','accepted_intake','rejected'].includes(result.receipt.state))throw Error('Receipt unavailable. Check status.');if(alive.current){setReceipt(result.receipt);notice(result.existing?'Existing registration':'Application received',result.receipt.townId+' · '+result.receipt.state.replace('_',' ')+'. Intake review is not final verification.');}}catch(e){if(alive.current)notice('Submission not confirmed',e.message);}finally{lock.current=false;if(alive.current)setBusy(false);}}
 const field=([k,label,max])=>k==='pickupPoint'?<View key={k}><SectionLabel c={c} title="Preferred pickup point *"/>{directory.status==='loading'?<Label color={c.muted}>Loading pickup points...</Label>:directory.status==='error'?<Label color={c.muted}>{directory.error}</Label>:directory.points.length===0?<Label color={c.muted}>No active pickup points are registered in your town. Ask your verifier for assistance.</Label>:directory.points.map(p=><Choice key={p.id} c={c} title={p.name} selected={data.pickupPoint===p.id} onPress={()=>set('pickupPoint',p.id)}/>)}<Action c={c} title="Refresh pickup points" tone="outline" disabled={busy||directory.status==='loading'} onPress={loadPoints}/></View>:k==='region'?<View key={k}><SectionLabel c={c} title="Town / region"/><Label color={c.ink} weight="700">{directory.region||'Town unavailable'}</Label></View>:k==='vehicleClass'?<View key={k}><SectionLabel c={c} title={label}/>{CLASSES.map(v=><Choice key={v} c={c} title={v} selected={data[k]===v} onPress={()=>set(k,v)}/>)}</View>:<Field key={k} c={c} label={label+' *'} value={data[k]} onChangeText={v=>set(k,v.slice(0,max))} placeholder={k==='licenceExpiry'?'YYYY-MM-DD':undefined} keyboardType={k==='contact'?'phone-pad':'default'}/>;
 return <View><Action c={c} title="Back" tone="outline" icon="back" disabled={busy} onPress={()=>Alert.alert('Leave registration?','Unsaved identity evidence will be cleared.',[{text:'Stay',style:'cancel'},{text:'Leave',onPress:onBack}])}/><View style={{backgroundColor:P.navy,borderRadius:15,padding:12,marginVertical:8,flexDirection:'row',gap:12,alignItems:'center'}}><Icon name="car" size={29} color="#FFFFFF"/><View style={{flex:1}}><Label color="#FFFFFF" size={23} weight="900">Register My Vehicle</Label><Label color="#FFFFFF" size={12}>Vehicle verification</Label></View></View><Label color={P.muted} size={12} weight="700">Step {step+1} of 4</Label><View style={{flexDirection:'row',gap:5,marginVertical:9}}>{steps.map((s,i)=><View key={s} style={{height:5,flex:1,borderRadius:4,backgroundColor:i<=step?c.orange:c.border}}/>)}</View><ScreenHeading c={c} title={steps[step]}/><Card c={c} style={{marginBottom:12}}>{step===0?<><Label color={c.muted} size={13} style={{marginBottom:14}}>Add your vehicle details for verification.</Label>{FIELDS.slice(7).map(field)}<Label color={c.muted} size={12}>Choose your preferred pickup point. Your verifier will confirm the assignment.</Label></>:step===1?FIELDS.slice(0,7).map(field):step===2?<><Label color={c.muted} size={13} style={{marginBottom:10}}>Five clear photos are mandatory. Keep ID text readable. Photos stay in this form until you deliberately download the PDF.</Label><View style={{flexDirection:'row',flexWrap:'wrap',gap:9}}>{EVIDENCE.map(([key,label])=><View key={key} style={{flexBasis:'47%',flexGrow:1,borderWidth:1,borderColor:c.border,borderRadius:12,padding:9,marginBottom:4}}><Label color={c.ink} size={15} weight="800">{label}</Label>{images[key]?<Image source={{uri:images[key].uri}} style={{width:'100%',height:110,resizeMode:'contain',marginTop:8}}/>:<View style={{height:88,alignItems:'center',justifyContent:'center',backgroundColor:c.canvas,borderRadius:8,marginVertical:8}}><Icon name="user" color={P.muted} size={28}/></View>}<Action c={c} title={images[key]?'Retake photo':'Capture photo'} icon="car" tone="outline" disabled={busy} onPress={()=>capture(key)}/>{images[key]?<Action c={c} title="Remove photo" tone="outline" disabled={busy} onPress={()=>clear(key)}/>:null}</View>)}</View></>:<>{FIELDS.map(([k,label])=><View key={k} style={{paddingVertical:7,borderBottomWidth:1,borderBottomColor:c.border}}><Label color={c.muted} size={12}>{label}</Label><Label color={c.ink} size={15} weight="700">{k==='pickupPoint'?(chosen?.name||'Selection unavailable'):data[k]}</Label></View>)}<Label color={c.blue} size={14} weight="800" style={{marginTop:12}}>{Object.keys(images).length} of 5 evidence photos</Label><Label color={c.muted} size={13} style={{marginTop:8}}>Send delivers the registration automatically to your town verifier. Registry acceptance and final verification are separate.</Label></>}</Card>{step<3?<Action c={c} title={step===0?'Continue registration':'Continue'} tone="primary" disabled={busy} onPress={advance}/>:<Action c={c} title="Download PDF" tone="outline" disabled={busy} onPress={confirmExport}/>}{step===3?<Action c={c} title={busy?'Sending / checking...':receipt?'Registration received':'Send'} tone="primary" disabled={busy||!!receipt} onPress={sendRegistration}/>:null}{step===0||step===3?<Action c={c} title="Check submission status" tone="outline" disabled={busy} onPress={checkStatus}/>:null}{receipt?<Card c={c}><Label color={c.ink} weight="800">{receipt.state==='accepted_intake'?'Intake accepted':receipt.state==='rejected'?'Rejected':'Awaiting town verifier'}</Label><Label color={c.muted} size={12}>{receipt.townId} · {receipt.id}</Label><Label color={c.muted} size={12}>Intake acceptance does not authorize rides.</Label></Card>:null}{step>0?<Action c={c} title="Previous step" tone="outline" disabled={busy} onPress={()=>setStep(s=>s-1)}/>:null}{file?<Card c={c}><Label weight="700">PDF saved</Label><Label size={12}>{file}</Label><Label size={12}>Open My Files and locate the folder you selected.</Label></Card>:null}<Label color={c.muted} size={12} style={{marginTop:10}}>Tap Send to submit directly to the authorized town verifier. Download PDF is optional. Keep this form open until submission is confirmed.</Label></View>;
}
