// Driver-only trip accounting. No passenger network calls or marketplace matching.
import {createHash} from 'node:crypto';
const T='sms_driver_trip_events_v1',BASE='/tablesdb/tisvike/tables/';
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(x);
const requestOk=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const acl=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
const labelOk=x=>typeof x==='string'&&/^[ -~]{2,64}$/.test(x)&&x===x.trim();
const hash=x=>createHash('sha256').update(x).digest('hex').slice(0,32);
const exact=(x,k)=>Object.keys(x).sort().join(',')===k.sort().join(',');
const rowId=(owner,req,kind)=>hash(owner+':'+req+':'+kind);
const eventView=r=>({requestId:r.requestId,kind:r.kind,destination:r.destination,at:r.at,cashCents:r.cashCents});
const TEST_ACCOUNT='6b13b90900002349f633',TEST_DRIVER='r7-0175b9ca0a1eb26adf49e5a0d62844af';
const synthetic=x=>typeof x==='string'&&/^(?:TST|TEST|DEMO|MOCK|SAMPLE)[-_ ]/i.test(x);
export async function handleSmsTrips({input,id,server,request,reply,fail,now=Date.now}){
 const stop=(status,error)=>{throw {status,error};};const call=(p,m='GET',data)=>request(p,server,m,data);const row=(t,k)=>BASE+t+'/rows/'+encodeURIComponent(k);
 async function read(t,k){const r=await call(row(t,k));if(r.status===404&&r.body?.type==='row_not_found')return null;if(r.status!==200||r.body?.$id!==k)stop(503,'sms_trip_store_unavailable');return r.body;}
 function checkEvent(r,req,kind){if(!r||!acl(r)||r.driverAccountId!==id||r.requestId!==req||!(kind==='terminal'?['completed','cancelled'].includes(r.kind):r.kind===kind)||!labelOk(r.destination)||!Number.isInteger(r.cashCents)||!Number.isFinite(Date.parse(r.at)))stop(503,'sms_trip_invalid_record');return r;}
 async function ready(){const r=await call(BASE+T);if(r.status!==200||r.body?.enabled!==true||r.body?.rowSecurity!==true||!acl(r.body))stop(503,'sms_trip_schema_not_ready');const i=await call(BASE+T+'/indexes/driver_events');if(i.status!==200||i.body?.status!=='available'||i.body?.type!=='key'||JSON.stringify(i.body?.columns??i.body?.attributes)!=='["driverAccountId"]')stop(503,'sms_trip_schema_not_ready');}
 async function eligible(){const a=await read('driver_availability',id);if(id===TEST_ACCOUNT||!a||!acl(a)||a.approved!==true||!idOk(a.driverId)||a.driverId===TEST_DRIVER)stop(403,'driver_not_eligible');const [d,e]=await Promise.all([read('drivers',a.driverId),read('driver_identity',a.driverId)]);if(d?.accountId!==id||d.archived===true||!e?.reviewedBy||!Number.isFinite(Date.parse(e.reviewedAt))||!(Date.parse(e.licenceExpiresAt)>now())||synthetic(d.plate)||synthetic(e.nationalIdNumber)||synthetic(e.licenceNumber))stop(403,'driver_not_eligible');}
 const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
 async function list(){let all=[],cursor=null;for(let i=0;i<50;i++){const r=await call(BASE+T+'/rows?'+[q('equal','driverAccountId',[id]),q('orderAsc','$id',[]),q('limit',null,[100]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'));if(r.status!==200||!Array.isArray(r.body?.rows))stop(503,'sms_trip_store_unavailable');for(const x of r.body.rows){if(!requestOk(x.requestId)||!['accepted','completed','cancelled'].includes(x.kind)||x.$id!==rowId(id,x.requestId,x.kind==='accepted'?'accepted':'terminal'))stop(503,'sms_trip_invalid_record');all.push(checkEvent(x,x.requestId,x.kind));}if(r.body.rows.length<100)return all;cursor=r.body.rows.at(-1).$id;}stop(503,'sms_trip_history_limit');}
 async function record(req,kind,destination,cashCents){const key=kind==='accepted'?'accepted':'terminal',rid=rowId(id,req,key);const expected={driverAccountId:id,requestId:req,kind,destination,cashCents};const same=r=>{checkEvent(r,req,key);if(Object.keys(expected).some(k=>r[k]!==expected[k]))stop(409,'sms_trip_conflict');return r;};let old=await read(T,rid);if(old)return same(old);const result=await call(BASE+T+'/rows','POST',{rowId:rid,data:{...expected,at:new Date(now()).toISOString()},permissions:[]});if(result.status!==201&&result.status!==409)stop(503,'sms_trip_result_unconfirmed');old=await read(T,rid);if(!old)stop(503,'sms_trip_result_unconfirmed');return same(old);}
 try{
  if(!idOk(id)||!input||typeof input!=='object'||Array.isArray(input))stop(400,'invalid_request');
  const op=input.op;if(!['smsTrip.list','smsTrip.accept','smsTrip.complete','smsTrip.cancel'].includes(op))stop(400,'invalid_request');
  const p=await read('profiles',id);if(p?.role!=='driver'||p.accountStatus!=='active')stop(403,'driver_account_required');await ready();
  if(op==='smsTrip.list'){
   if(!exact(input,['op']))stop(400,'invalid_request');const all=await list();const accepted=new Map(all.filter(x=>x.kind==='accepted').map(x=>[x.requestId,x]));const terminal=new Map(all.filter(x=>x.kind!=='accepted').map(x=>[x.requestId,x]));if([...terminal].some(([k,r])=>!accepted.has(k)||accepted.get(k).destination!==r.destination))stop(503,'sms_trip_invalid_record');const completed=[...terminal.values()].filter(x=>x.kind==='completed');return reply(200,{ok:true,owner:id,events:all.map(eventView),completedCount:completed.length,recordedCashCents:completed.filter(x=>x.cashCents>=0).reduce((s,x)=>s+x.cashCents,0),cashRecordedCount:completed.filter(x=>x.cashCents>=0).length});
  }
  if(!requestOk(input.requestId))stop(400,'invalid_request');
  if(op==='smsTrip.accept'){
   if(!exact(input,['op','requestId','destination'])||!labelOk(input.destination))stop(400,'invalid_request');await eligible();const terminal=await read(T,rowId(id,input.requestId,'terminal'));if(terminal)stop(409,'sms_trip_already_closed');const r=await record(input.requestId,'accepted',input.destination,-1);return reply(200,{ok:true,event:eventView(r)});
  }
  const complete=op==='smsTrip.complete';if(!exact(input,complete?['op','requestId','cashCents']:['op','requestId'])||(complete&&(!Number.isInteger(input.cashCents)||input.cashCents< -1||input.cashCents>999999)))stop(400,'invalid_request');
  const accepted=await read(T,rowId(id,input.requestId,'accepted'));if(!accepted)stop(409,'sms_trip_not_accepted');checkEvent(accepted,input.requestId,'accepted');const r=await record(input.requestId,complete?'completed':'cancelled',accepted.destination,complete?input.cashCents:-1);return reply(200,{ok:true,event:eventView(r)});
 }catch(e){return fail(e?.status||503,e?.error||'sms_trip_service_unavailable');}
}
