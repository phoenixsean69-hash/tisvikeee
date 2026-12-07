import {randomInt, createHash} from 'node:crypto';
const BASE='/tablesdb/tisvike/tables/';
const I='trusted_identities', R='trusted_relationships', L='trusted_invite_limits', E='trusted_events', S='trusted_signals';
export const TRUSTED_OPS=['trusted.identity.get','trusted.identity.rotate','trusted.invite.send','trusted.invite.accept','trusted.invite.decline','trusted.relationships.list','trusted.relationship.revoke'];
const keys={ 'trusted.identity.get':[], 'trusted.identity.rotate':[], 'trusted.invite.send':['secretId'], 'trusted.invite.accept':['relationshipId','version'], 'trusted.invite.decline':['relationshipId','version'], 'trusted.relationships.list':[], 'trusted.relationship.revoke':['relationshipId','version'] };
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(x);
const privateRow=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
const hash=(...s)=>createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0,32);
const token=()=>String.fromCharCode(65+randomInt(26),65+randomInt(26))+String(randomInt(10000)).padStart(4,'0');
const shortTokenOk=s=>typeof s==='string'&&/^[A-Z]{2}[0-9]{4}$/.test(s);
// Legacy codes remain valid until their owner explicitly rotates them.
const tokenOk=s=>shortTokenOk(s)||typeof s==='string'&&/^TV-[A-F0-9]{32}$/.test(s);
const states=new Set(['pending','active','declined','revoked']);
const validDate=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
const version=r=>r.updatedAt;
const view=(r,now)=>({id:r.$id,status:r.status==='pending'&&Date.parse(r.expiresAt)<=now?'expired':r.status,userId:r.userId,trustedUserId:r.trustedUserId,createdAt:r.createdAt,updatedAt:r.updatedAt,expiresAt:r.expiresAt,version:version(r)});
export async function handleTrusted({input,id,server,request,reply,fail,now=Date.now,generateCode=token}){
 const stop=(status,error)=>{throw {status,error}};
 const call=(p,m='GET',d)=>request(p,server,m,d);
 const row=(t,k)=>BASE+t+'/rows/'+encodeURIComponent(k);
 const collection=t=>BASE+t+'/rows';
 const stamp=()=>new Date(now()).toISOString();
 const read=async(t,k)=>{const a=await call(row(t,k));if(a.status===404&&a.body?.type==='row_not_found')return null;if(a.status!==200||a.body?.$id!==k||!privateRow(a.body))stop(503,'trusted_store_unavailable');return a.body;};
 const profile=async(k,role)=>{const p=await read('profiles',k);return p?.accountStatus==='active'&&p.role===role?p:null;};
 const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
 const find=async(t,key,value,limit=50,cursor)=>{const a=await call(collection(t)+'?'+[q('equal',key,[value]),q('limit',null,[limit]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'));if(a.status!==200||!Array.isArray(a.body?.rows)||a.body.rows.some(r=>r[key]!==value||!validId(r.$id)||!privateRow(r)))stop(503,'trusted_store_unavailable');return a.body.rows;};
 const validRelation=r=>r&&validId(r.$id)&&validId(r.userId)&&validId(r.trustedUserId)&&r.userId!==r.trustedUserId&&states.has(r.status)&&[r.createdAt,r.updatedAt,r.expiresAt].every(validDate);
 // Five unique attempt slots per account per fixed 15-minute window. Unique row IDs are atomic; all syntactically valid attempts consume a slot, including unknown IDs.
 async function reserveAttempt(){const w=String(Math.floor(now()/900000));for(let i=0;i<5;i++){const a=await call(collection(L),'POST',{rowId:hash('invite-limit',id,w,i),data:{userId:id,windowKey:w,createdAt:stamp()},permissions:[]});if(a.status===201)return;if(a.status!==409)stop(503,'trusted_rate_limit_unavailable');}stop(429,'trusted_invite_rate_limited');}
 async function verifyPrivate(){const a=await Promise.all([I,R,L,E,S].map(t=>call(BASE+t)));if(a.some(x=>x.status!==200||!privateRow(x.body)||x.body.enabled!==true||x.body.rowSecurity!==true))stop(503,'trusted_schema_not_ready');}
 // Each old state has one possible outgoing event id. Staging event + state together ensures competing transitions cannot both commit, even if staged from stale reads.
 async function transition(old,next,data){const rid=old?.$id||hash('relationship',data.userId,data.trustedUserId);const eventId=hash('trusted-transition',rid,old?version(old):'initial');const tr=await call('/tablesdb/transactions','POST',{});if(tr.status!==201||!validId(tr.body?.$id))stop(503,'trusted_transaction_unavailable');const tx=tr.body.$id;
  try{const e=await call(collection(E),'POST',{rowId:eventId,data:{relationshipId:rid,actorId:id,eventType:next,createdAt:data.updatedAt},permissions:[],transactionId:tx});if(e.status!==201)stop(e.status===409?409:503,'trusted_refresh_required');
   const a=old?await call(row(R,rid),'PATCH',{data,transactionId:tx}):await call(collection(R),'POST',{rowId:rid,data,permissions:[],transactionId:tx});if(a.status!==(old?200:201))stop(a.status===409?409:503,'trusted_refresh_required');
   // A single opaque invalidation row per account. No relationship, code or location data is exposed.
   // Both signals commit atomically with the private relationship and its audit event.
   for(const participant of [old?.userId||data.userId,old?.trustedUserId||data.trustedUserId]){
    if(!validId(participant))stop(503,'trusted_store_unavailable');
    const signal=await call(row(S,participant),'PUT',{data:{revision:eventId},permissions:['read("user:'+participant+'")'],transactionId:tx});
    if(![200,201].includes(signal.status))stop(503,'trusted_result_unconfirmed');
   }
   const c=await call('/tablesdb/transactions/'+tx,'PATCH',{commit:true});if(c.status!==200||c.body?.status!=='committed')stop(c.status===409?409:503,'trusted_result_unconfirmed');
   const saved=await read(R,rid);if(!validRelation(saved)||saved.status!==next||Date.parse(saved.updatedAt)!==Date.parse(data.updatedAt))stop(409,'trusted_refresh_required');return saved;
  }catch(e){try{await call('/tablesdb/transactions/'+tx,'PATCH',{rollback:true});}catch{}throw e;}}
 async function describe(r){const other=r.userId===id?r.trustedUserId:r.userId;const p=await profile(other,r.userId===id?'trusted_user':'user');return {...view(r,now()),otherName:p&&((r.userId!==id)||r.status==='active')?String(p.fullName||'').slice(0,128):null,otherAvailable:!!p};}
 try{
  if(!validId(id)||!input||typeof input!=='object'||Array.isArray(input)||!TRUSTED_OPS.includes(input.op)||!(Object.keys(input).sort().join(',')===['op',...keys[input.op]].sort().join(',')||input.op==='trusted.relationships.list'&&Object.keys(input).sort().join(',')==='cursor,op'&&validId(input.cursor)))stop(400,'invalid_request');
  const p=await read('profiles',id);if(p?.accountStatus!=='active'||!['user','trusted_user'].includes(p.role))stop(403,'access_denied');
  const op=input.op;if(op.startsWith('trusted.identity.')&&p.role!=='trusted_user'||op==='trusted.invite.send'&&p.role!=='user'||['trusted.invite.accept','trusted.invite.decline'].includes(op)&&p.role!=='trusted_user')stop(403,'access_denied');
  await verifyPrivate();
  if(op.startsWith('trusted.identity.')){
   let r=await read(I,id);if(r&&!tokenOk(r.secretId))stop(503,'trusted_store_unavailable');
   if(r&&op.endsWith('.get'))return reply(200,{ok:true,secretId:r.secretId});
   const old=r?.secretId;for(let attempt=0;attempt<5;attempt++){
    const secretId=generateCode();if(!shortTokenOk(secretId))stop(503,'trusted_identity_unconfirmed');if(secretId===old)continue;
    const t=stamp();const a=r?await call(row(I,id),'PATCH',{data:{secretId,rotatedAt:t}}):await call(collection(I),'POST',{rowId:id,data:{secretId,createdAt:t,rotatedAt:t},permissions:[]});
    if(a.status===(r?200:201)){const saved=await read(I,id);if(saved?.secretId!==secretId)stop(409,'trusted_refresh_required');return reply(200,{ok:true,secretId});}
    if(a.status!==409)stop(503,'trusted_identity_unconfirmed');
    const current=await read(I,id);if(!r&&current&&tokenOk(current.secretId)){if(op.endsWith('.get'))return reply(200,{ok:true,secretId:current.secretId});stop(409,'trusted_refresh_required');}
    if(r&&current?.secretId!==old)stop(409,'trusted_refresh_required');
   }stop(503,'trusted_identity_unconfirmed');
  }
  if(op==='trusted.invite.send'){
   const secretId=typeof input.secretId==='string'?input.secretId.trim().toUpperCase():'';if(!tokenOk(secretId))stop(400,'invalid_secret_id');await reserveAttempt();const targets=await find(I,'secretId',secretId,2);if(targets.length!==1||targets[0].$id===id||!await profile(targets[0].$id,'trusted_user'))stop(404,'trusted_id_not_available');const target=targets[0].$id;const rid=hash('relationship',id,target),old=await read(R,rid);if(old&&(!validRelation(old)||old.userId!==id||old.trustedUserId!==target))stop(503,'trusted_store_unavailable');if(old&&(old.status==='active'||old.status==='pending'&&Date.parse(old.expiresAt)>now()))return reply(200,{ok:true,relationship:view(old,now())});
   // Declined/revoked contacts cannot be repeatedly re-invited via the same relationship in this initial release.
   if(old&&old.status!=='pending')stop(409,'trusted_relationship_closed');
   const updatedAt=new Date(Math.max(now(),old?Date.parse(old.updatedAt)+1:0)).toISOString();const data={userId:id,trustedUserId:target,status:'pending',createdAt:updatedAt,updatedAt,expiresAt:new Date(now()+7*86400000).toISOString()};const identity=await read(I,target);if(identity?.secretId!==secretId)stop(404,'trusted_id_not_available');return reply(200,{ok:true,relationship:view(await transition(old,'pending',data),now())});}
  if(op==='trusted.relationships.list'){const field=p.role==='user'?'userId':'trustedUserId';if(input.cursor){const cursor=await read(R,input.cursor);if(!validRelation(cursor)||cursor[field]!==id)stop(403,'access_denied');}const rows=await find(R,field,id,20,input.cursor);if(rows.some(r=>!validRelation(r)))stop(503,'trusted_store_unavailable');const result=await Promise.all(rows.map(r=>r.status==='revoked'||r.status==='declined'||r.status==='pending'&&Date.parse(r.expiresAt)<=now()?view(r,now()):describe(r)));return reply(200,{ok:true,relationships:result,nextCursor:rows.length===20?rows.at(-1).$id:null});}
  if(!validId(input.relationshipId)||!validDate(input.version))stop(400,'invalid_request');const r=await read(R,input.relationshipId);if(!validRelation(r)||!(r.userId===id&&p.role==='user'||r.trustedUserId===id&&p.role==='trusted_user'))stop(403,'access_denied');if(version(r)!==input.version)stop(409,'trusted_refresh_required');let next;
  if(op==='trusted.relationship.revoke'){if(!['pending','active'].includes(r.status))stop(409,'trusted_invalid_transition');next='revoked';}else{if(r.trustedUserId!==id||r.status!=='pending'||Date.parse(r.expiresAt)<=now())stop(409,'trusted_invalid_transition');next=op.endsWith('.accept')?'active':'declined';if(next==='active'&&!await profile(r.userId,'user'))stop(403,'access_denied');}
  const updatedAt=new Date(Math.max(now(),Date.parse(r.updatedAt)+1)).toISOString();return reply(200,{ok:true,relationship:view(await transition(r,next,{status:next,updatedAt}),now())});
 }catch(e){return fail(e?.status||503,e?.error||'trusted_service_unavailable');}
}
