// M07 regional intake. All identity evidence is applicant-declared; no legal verification.
import {createHash} from 'node:crypto';
import {EVIDENCE,FIELDS,normalizeRegistration,evidenceComplete} from './registration-core.js';
import {makeRegistrationPdf} from './registration-pdf.js';
const DB='/tablesdb/tisvike/tables/', FB='/storage/buckets/pickup-photos/files';
const keys=['nationalIdFrontFileId','nationalIdBackFileId','licenceFrontFileId','licenceBackFileId','holdingIdFileId'];
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(x);
const hash=x=>createHash('sha256').update(x).digest('hex');
const rid=(...a)=>'r7-'+hash(JSON.stringify(a)).slice(0,32);
const townOf=x=>typeof x==='string'?x.trim().toLowerCase().replace(/\s+/g,'-'):'';
const norm=x=>String(x??'').trim().toLowerCase().replace(/\s+/g,' ');
const plate=x=>String(x??'').toUpperCase().replace(/[\s-]+/g,'');
const ok=r=>[200,201].includes(r.status);
const missing=r=>r.status===404&&r.body?.type==='row_not_found';
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const query=(method,attribute,values)=>JSON.stringify({method,...(attribute?{attribute}:{}),values});
const qs=(...q)=>'?'+q.map(x=>'queries[]='+encodeURIComponent(x)).join('&');
const listPath=(t)=>DB+t+'/rows';
const fileType=(f)=>f?.mimeType==='image/jpeg'||f?.mimeType==='image/png';
class Stop extends Error {constructor(status,code){super(code);this.status=status;}}
const stop=(s,c)=>{throw new Stop(s,c);};
export async function handleRegional({input,id,server,endpoint,request,fetcher,reply,fail,generate=makeRegistrationPdf}){
 const req=(p,m='GET',d)=>request(p,server,m,d);
 const read=(t,r)=>req(listPath(t)+'/'+encodeURIComponent(r));
 const acl=team=>['read("team:'+team+'")'];
 const must=async(p,m,d)=>{const r=await req(p,m,d);if(!ok(r))stop(503,'regional_service_unavailable');return r.body;};
 async function list(t){let out=[],cursor;for(let page=0;page<50;page++){const r=await must(listPath(t)+qs(query('limit',null,[100]),query('orderAsc','$id',[]),...(cursor?[query('cursorAfter',null,[cursor])]:[])));if(!Array.isArray(r.rows))stop(503,'regional_service_unavailable');out.push(...r.rows);if(r.rows.length<100)return out;cursor=r.rows.at(-1).$id;}stop(503,'registry_scan_limit');}
 async function ready(){const tables=['submissions','submission_decisions','driver_identity','verifier_assignments'];const [bucket,...ts]=await Promise.all([must('/storage/buckets/pickup-photos'),...tables.map(t=>must(DB+t))]);if(ts.some(t=>t.rowSecurity!==true||!Array.isArray(t.$permissions)||t.$permissions.length!==0)||bucket.fileSecurity!==true||!Array.isArray(bucket.$permissions)||bucket.$permissions.some(p=>!p.startsWith('create(')))stop(503,'regional_permissions_not_ready');}
 async function member(team,uid){const r=await must('/teams/'+encodeURIComponent(team)+'/memberships'+qs(query('limit',null,[100])));return Array.isArray(r.memberships)&&r.memberships.some(m=>m.userId===uid&&m.confirm===true);}
 async function route(town){if(!/^[a-z0-9][a-z0-9-]{0,27}$/.test(town))stop(400,'invalid_town');const r=await read('verifier_assignments',town+'-primary');if(missing(r))stop(409,'no_town_verifier');if(!ok(r))stop(503,'routing_unavailable');const a=r.body;if(a.active!==true||a.townId!==town||!validId(a.verifierId)||a.teamId!=='verifiers-'+town)stop(409,'no_town_verifier');const checks=await Promise.all([member(a.teamId,a.verifierId),member('tisvike-verifiers',a.verifierId),member('tisvike-pickup-managers',a.verifierId)]);if(!checks.every(Boolean))stop(409,'no_town_verifier');return a;}
 async function driver(){const r=await read('profiles',id);if(!ok(r)||r.body.$id!==id||r.body.role!=='driver'||r.body.accountStatus!=='active')stop(403,'active_driver_required');return r.body;}
 async function receipt(row){if(row.applicantId!==id||row.source!=='mobile'||row.kind!=='taxi')stop(403,'access_denied');const d=await read('submission_decisions',row.$id);if(!ok(d)&&!missing(d))stop(503,'status_unavailable');const state=missing(d)?'pending':d.body.outcome==='accepted'?'accepted_intake':d.body.outcome==='rejected'?'rejected':null;if(!state)stop(503,'status_unavailable');return {id:row.$id,townId:row.townId,state};}
 async function fileInfo(fid){return req(FB+'/'+encodeURIComponent(fid));}
 async function download(fid){const r=await fetcher(endpoint+FB+'/'+encodeURIComponent(fid)+'/view',{headers:{'X-Appwrite-Project':'tisvike',...server},signal:AbortSignal.timeout(10000)});if(!r.ok)stop(503,'evidence_unavailable');return Buffer.from(await r.arrayBuffer());}
 async function store(fid,bytes,type,name,permissions){const form=new FormData();form.append('fileId',fid);form.append('file',new Blob([bytes],{type}),name);permissions.forEach(p=>form.append('permissions[]',p));const r=await fetcher(endpoint+FB,{method:'POST',headers:{'X-Appwrite-Project':'tisvike',...server},body:form,signal:AbortSignal.timeout(12000)});if(r.status!==201&&r.status!==200&&r.status!==409)stop(503,'evidence_upload_failed');const f=await fileInfo(fid);if(!ok(f)||f.body.mimeType!==type||f.body.sizeOriginal!==bytes.length||f.body.chunksUploaded!==f.body.chunksTotal||JSON.stringify(f.body.$permissions)!==JSON.stringify(permissions))stop(503,'evidence_upload_failed');if(r.status===409&&hash(await download(fid))!==hash(bytes))stop(409,'evidence_conflict');return fid;}
 try{
  if(!validId(id))stop(401,'sign_in_required');
  // M08_PICKUP_SELECTOR: expose only the minimal active town directory to active drivers.
  if(input.op==='registration.pickupPoints'){
   if(!exact(input,['op']))stop(400,'invalid_request');const profile=await driver();const town=townOf(profile.region);
   if(!/^[a-z0-9][a-z0-9-]{0,27}$/.test(town))stop(400,'invalid_town');
   const points=(await list('pickup_points')).filter(p=>p.active===true&&p.archived!==true&&townOf(p.region)===town&&validId(p.$id)&&typeof p.name==='string'&&p.name.trim().length>0).map(p=>({id:p.$id,name:p.name})).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
   return reply(200,{ok:true,region:profile.region,points});
  }
  if(input.op==='registration.status'){
   if(!exact(input,['op']))stop(400,'invalid_request');await driver();await ready();const r=await read('submissions',rid(id));if(missing(r))return reply(200,{ok:true,receipt:null});if(!ok(r))stop(503,'status_unavailable');return reply(200,{ok:true,receipt:await receipt(r.body)});
  }
  if(input.op==='registration.send'){
   if(!exact(input,['op','fields','photos'])||!exact(input.fields,FIELDS.map(f=>f[0]))||!exact(input.photos,EVIDENCE.map(f=>f[0])))stop(400,'invalid_request');const profile=await driver();await ready();const submissionId=rid(id);const old=await read('submissions',submissionId);if(ok(old))return reply(200,{ok:true,receipt:await receipt(old.body),existing:true});if(!missing(old))stop(503,'status_unavailable');
   let fields;try{fields=normalizeRegistration(input.fields);}catch{stop(400,'invalid_fields');}const town=townOf(fields.region);if(town!==townOf(profile.region))stop(400,'profile_town_mismatch');const a=await route(town);
   const photos=Object.fromEntries(EVIDENCE.map(([k])=>[k,{base64:input.photos[k]}]));if(!evidenceComplete(photos))stop(400,'invalid_evidence');let parts;try{parts=EVIDENCE.map(([k])=>{const b=Buffer.from(photos[k].base64,'base64');if(b.toString('base64')!==photos[k].base64||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)throw Error('jpeg');return b;});}catch{stop(400,'invalid_evidence');}if(parts.reduce((s,b)=>s+b.length,0)>4*1024*1024)stop(413,'evidence_too_large');
   const points=await list('pickup_points');const eligible=points.filter(p=>p.active===true&&p.archived!==true&&townOf(p.region)===town&&validId(p.$id));const byId=eligible.filter(p=>p.$id===fields.pickupPoint);const matches=byId.length?byId:eligible.filter(p=>norm(p.name)===norm(fields.pickupPoint));if(matches.length!==1)stop(400,'pickup_point_not_found');
   const drivers=await list('drivers');if(drivers.some(d=>plate(d.plate)===plate(fields.plate)||d.accountId===id))stop(409,'driver_already_registered');
   let pdf;try{pdf=Buffer.from(await generate({...fields,pickupPoint:matches[0].name},photos));}catch{stop(400,'invalid_evidence');}if(pdf.length>4*1024*1024+65536||pdf.subarray(0,5).toString()!=='%PDF-')stop(413,'evidence_too_large');
   const permissions=acl(a.teamId),manifest=hash(JSON.stringify([fields,parts.map(hash),a.teamId]));const refs=Object.fromEntries(keys.map((k,i)=>[k,rid(id,manifest,k)])),pdfId=rid(id,manifest,'pdf');
   const details={...fields,pickupPointId:matches[0].$id,evidenceFileId:pdfId,evidenceImages:refs};delete details.pickupPoint;const payload=JSON.stringify({kind:'taxi',details});if(payload.length>4096)stop(400,'invalid_fields');
   // All six uploads must succeed before a queue row is made visible. Retry uses the same file IDs.
   await Promise.all([...parts.map((b,i)=>store(refs[keys[i]],b,'image/jpeg',EVIDENCE[i][0]+'.jpg',permissions)),store(pdfId,pdf,'application/pdf','registration.pdf',permissions)]);
   const current=await route(town);if(current.verifierId!==a.verifierId||current.teamId!==a.teamId)stop(409,'assignment_changed');
   const r=await req(listPath('submissions'),'POST',{rowId:submissionId,data:{kind:'taxi',label:fields.displayName,payload,submittedBy:id,applicantId:id,townId:town,assignedVerifierId:a.verifierId,source:'mobile'},permissions});if(ok(r))return reply(200,{ok:true,receipt:await receipt(r.body)});const winner=await read('submissions',submissionId);if(ok(winner))return reply(200,{ok:true,receipt:await receipt(winner.body),existing:true});stop(503,'submission_not_confirmed');
  }
  if(input.op==='registration.review'){
   if(!exact(input,['op','submissionId','outcome','reason'])||!validId(input.submissionId)||!['accepted','rejected'].includes(input.outcome)||typeof input.reason!=='string'||!input.reason.trim()||input.reason.length>500)stop(400,'invalid_request');await ready();const row=await read('submissions',input.submissionId);if(!ok(row)||row.body.kind!=='taxi')stop(403,'access_denied');const s=row.body,a=await route(s.townId);if(a.verifierId!==id||s.assignedVerifierId!==id)stop(403,'access_denied');const prior=await read('submission_decisions',s.$id);if(ok(prior))stop(409,'already_reviewed');if(!missing(prior))stop(503,'review_unavailable');
   const writes=[];const permissions=acl(a.teamId);const reason=input.reason.trim();if(input.outcome==='accepted'&&!reason.startsWith('Intake checks: ID both sides, licence both sides, holding-ID photo and declared details compared. '))stop(400,'review_attestation_required');
   if(input.outcome==='accepted'){
    let p;try{p=JSON.parse(s.payload);}catch{stop(400,'invalid_fields');}const d=p?.details;if(p?.kind!=='taxi'||!d||townOf(d.region)!==s.townId||!validId(d.evidenceFileId)||!d.evidenceImages||!keys.every(k=>validId(d.evidenceImages[k]))||new Set([d.evidenceFileId,...keys.map(k=>d.evidenceImages[k])]).size!==6||!d.nationalIdRef||!d.licenceNumber)stop(400,'incomplete_evidence');
    const fs=await Promise.all([d.evidenceFileId,...keys.map(k=>d.evidenceImages[k])].map(fileInfo));if(fs.some((f,i)=>!ok(f)||JSON.stringify(f.body.$permissions)!==JSON.stringify(permissions)||(i===0?f.body.mimeType!=='application/pdf':!fileType(f.body))))stop(400,'incomplete_evidence');
    const points=await list('pickup_points'),point=points.find(p=>p.$id===d.pickupPointId&&p.active===true&&p.archived!==true&&townOf(p.region)===s.townId);if(d.pickupPointId&&!point)stop(400,'pickup_point_not_found');
    try{normalizeRegistration({...d,pickupPoint:point?.name||'Unassigned'});}catch{stop(400,'invalid_fields');}
    const drivers=await list('drivers');if(drivers.some(x=>plate(x.plate)===plate(d.plate)||(s.applicantId&&x.accountId===s.applicantId)))stop(409,'driver_already_registered');
    writes.push(['drivers',{displayName:d.displayName,region:d.region,vehicle:d.vehicle,plate:d.plate,pickupPointId:d.pickupPointId||null,vehicleColor:d.vehicleColor,vehicleClass:d.vehicleClass,accountId:s.applicantId||null},[]]);
    writes.push(['driver_identity',{...Object.fromEntries(keys.map(k=>[k,d.evidenceImages[k]])),nationalIdNumber:d.nationalIdRef,licenceNumber:d.licenceNumber,licenceClass:d.licenceClass,licenceExpiresAt:d.licenceExpiry,registrationPdfFileId:d.evidenceFileId,reviewedBy:id,reviewedAt:new Date().toISOString()},permissions]);
   }
   writes.push(['submission_decisions',{outcome:input.outcome,reason,reviewedBy:id},permissions]);const tx=await must('/tablesdb/transactions','POST',{ttl:60});if(!validId(tx.$id))stop(503,'review_unavailable');const txPath='/tablesdb/transactions/'+tx.$id;try{for(const [t,data,permissions] of writes)await must(listPath(t),'POST',{rowId:s.$id,data,permissions,transactionId:tx.$id});await must(txPath,'PATCH',{commit:true});}catch(e){await req(txPath,'PATCH',{rollback:true}).catch(()=>{});stop(503,'review_not_confirmed');}return reply(200,{ok:true,outcome:input.outcome});
  }
  stop(400,'invalid_request');
 }catch(e){return fail(e instanceof Stop?e.status:503,e instanceof Stop?e.message:'regional_service_unavailable');}
}
