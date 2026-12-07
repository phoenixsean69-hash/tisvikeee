import {createHash} from 'node:crypto';
import {notifyWaysLifecycle} from './ways-link.js';
import {handleDriverVehicle} from './driver-vehicle.js';
const B='/tablesdb/tisvike/tables/', T='scheduled_rides', E='scheduled_ride_events', S='ride_signals', W='scheduled_ride_slots', J='sms_driver_trip_events_v1', L='ways_pickup_links', O='online_pickups';
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(x);
const ridOk=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const privateRow=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const hash=(...v)=>createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,32);
const text=(x,min,max)=>typeof x==='string'&&x.length>=min&&x.length<=max&&x===x.trim()&&!/[\x00-\x1f\x7f]/.test(x);
const destinationOk=x=>text(x,2,64)&&/^[ -~]+$/.test(x);
const coord=x=>typeof x==='string'&&x.length<=64&&/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(x)&&x.split(',').map(Number).every((n,i)=>Number.isFinite(n)&&Math.abs(n)<=(i?180:90));
const phone=x=>String(x||'').replace(/[ ()-]/g,'').replace(/^0(\d{9})$/,'+263$1').replace(/^263(\d{9})$/,'+263$1');
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const canonical=x=>new Date(Date.parse(x)).toISOString();
const stop=(status,error)=>{throw {status,error};};
const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
const createKeys=['op','requestId','driverPhone','pickupLabel','pickup','destination','drop','pickupAt','identification'];
const storedKeys=['passengerId','driverId','pickupLabel','pickup','destination','drop','pickupAt','identification','createdAt','updatedAt','state'];
const validRow=r=>r&&ridOk(r.$id)&&idOk(r.passengerId)&&idOk(r.driverId)&&r.passengerId!==r.driverId&&text(r.pickupLabel,2,100)&&destinationOk(r.destination)&&coord(r.pickup)&&coord(r.drop)&&text(r.identification,0,200)&&[r.pickupAt,r.createdAt,r.updatedAt].every(date)&&['pending','accepted','declined','cancelled','started'].includes(r.state);
// Reserve a conservative 60-minute pickup window, rounded outward to 15-minute boundaries.
export const SLOT_MS=15*60000, BOOKING_WINDOW_MS=60*60000;
export function bookingSlots(row){const start=Date.parse(row.pickupAt);if(!Number.isFinite(start)||!idOk(row.driverId))stop(503,'schedule_invalid_slot');const result=[];for(let at=Math.floor(start/SLOT_MS)*SLOT_MS;at<start+BOOKING_WINDOW_MS;at+=SLOT_MS)result.push({id:hash('driver-slot-v1',row.driverId,at),slotAt:new Date(at).toISOString()});return result;}
export function scheduledState(row,now){return (row.state==='pending'&&Date.parse(row.pickupAt)<=now||row.state==='accepted'&&Date.parse(row.pickupAt)+2*3600000<=now)?'expired':row.state;}
export function scheduledTransition(row,action,actor,now){
 const state=scheduledState(row,now),driver=actor===row.driverId,passenger=actor===row.passengerId;
 if(!driver&&!passenger)stop(403,'access_denied');
 if(action==='accept'||action==='decline'){
  if(!driver)stop(403,'access_denied');
  const target=action==='accept'?'accepted':'declined';
  if(state===target)return target;
  if(state!=='pending'||now>=Date.parse(row.pickupAt))stop(409,'schedule_not_pending');
  return target;
 }
 if(action==='start'){
  if(!driver)stop(403,'access_denied');
  if(state==='started')return state;
  if(state!=='accepted'||now<Date.parse(row.pickupAt)-30*60000)stop(409,'schedule_start_not_due');
  return 'started';
 }
 if(action==='cancel'){
  if(state==='cancelled')return state;
  if(!['pending','accepted'].includes(state))stop(409,'schedule_not_cancellable');
  return 'cancelled';
 }
 stop(400,'invalid_request');
}
async function verifyDriver({id,request,server,now}){let r;await handleDriverVehicle({input:{op:'vehicle.get'},id,request,server,reply:(status,body)=>{r={status,...body};},fail:(status,error)=>{r={status,error};}});if(r?.status===503)stop(503,'driver_verification_unconfirmed');return r?.status===200&&!!r.vehicle&&Date.parse(r.vehicle.licenceExpiresAt)>now;}
const tripEventId=(owner,rid,kind)=>createHash('sha256').update(owner+':'+rid+':'+kind).digest('hex').slice(0,32);
// Block use of legacy immediate-ride entry points for reserved scheduled booking IDs.
export async function isScheduledReference({request,server,requestId}){
 if(!ridOk(requestId))return false;
 const r=await request(B+T+'/rows/'+requestId,server);
 if(r.status===404&&r.body?.type==='row_not_found')return false;
 if(r.status!==200||r.body?.$id!==requestId||!privateRow(r.body))stop(503,'schedule_store_unavailable');
 return true;
}
export async function handleScheduledRide({input,id,server,request,reply,fail,now=Date.now,eligibleDriver=verifyDriver}){
 const call=(p,m='GET',d)=>request(p,server,m,d), row=(t,k)=>B+t+'/rows/'+encodeURIComponent(k), collection=t=>B+t+'/rows';
 const read=async(t,k)=>{const r=await call(row(t,k));if(r.status===404&&r.body?.type==='row_not_found')return null;if(r.status!==200||r.body?.$id!==k||!privateRow(r.body))stop(503,'schedule_store_unavailable');return r.body;};
 const list=async(t,field,value,limit=50,cursor)=>{const r=await call(collection(t)+'?'+[q('equal',field,[value]),q('orderAsc','$id',[]),q('limit',null,[limit]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'));if(r.status!==200||!Array.isArray(r.body?.rows)||r.body.rows.length>limit||r.body.rows.some(x=>!privateRow(x)||!idOk(x.$id)||x[field]!==value))stop(503,'schedule_store_unavailable');return r.body.rows;};
 const view=async r=>{
  const value={...Object.fromEntries(storedKeys.map(k=>[k,r[k]])),requestId:r.$id,state:scheduledState(r,now())};
  if(r.state==='started'){
   const terminal=await read(J,tripEventId(r.driverId,r.$id,'terminal'));
   if(terminal){if(terminal.driverAccountId!==r.driverId||terminal.requestId!==r.$id||terminal.destination!==r.destination||!['completed','cancelled'].includes(terminal.kind)||!date(terminal.at)||Date.parse(terminal.at)<Date.parse(r.updatedAt))stop(503,'schedule_trip_invalid');value.state=terminal.kind;value.endedAt=canonical(terminal.at);}
   value.startedAt=canonical(r.updatedAt);
  }
  return value;
 };
 async function persist(old,data,rid,startGuard){
  const eventId=hash('scheduled-ride',rid,old?canonical(old.updatedAt):'initial');
  const txr=await call('/tablesdb/transactions','POST',{});if(txr.status!==201||!idOk(txr.body?.$id))stop(503,'schedule_transaction_unavailable');const tx=txr.body.$id;
  try{
   const event=await call(collection(E),'POST',{rowId:eventId,data:{requestId:rid,actorId:id,state:data.state,at:data.updatedAt},permissions:[],transactionId:tx});if(event.status!==201)stop(event.status===409?409:503,'schedule_refresh_required');
   if(data.state==='accepted'&&old?.state==='pending'){
    for(const slot of bookingSlots(data)){
     const r=await call(collection(W),'POST',{rowId:slot.id,data:{driverId:data.driverId,requestId:rid,slotAt:slot.slotAt},permissions:[],transactionId:tx});
     if(r.status!==201)stop(r.status===409?409:503,r.status===409?'schedule_driver_busy':'schedule_slot_unconfirmed');
    }
   }
   if(data.state==='cancelled'&&old?.state==='accepted'){
    for(const slot of bookingSlots(old)){
     const reserved=await read(W,slot.id);if(!reserved||reserved.requestId!==rid||reserved.driverId!==old.driverId||!date(reserved.slotAt)||canonical(reserved.slotAt)!==slot.slotAt)stop(503,'schedule_slot_unconfirmed');
     const r=await call(row(W,slot.id),'DELETE',{transactionId:tx});if(r.status!==204)stop(r.status===409?409:503,'schedule_slot_unconfirmed');
    }
   }
   if(data.state==='started'&&old?.state==='accepted'){
    if(!startGuard)stop(503,'schedule_start_guard_missing');
    const guard=await call(collection(E),'POST',{rowId:startGuard,data:{requestId:rid,actorId:id,state:'start_guard',at:data.updatedAt},permissions:[],transactionId:tx});if(guard.status!==201)stop(guard.status===409?409:503,'schedule_driver_on_trip');
    // Existing trip journal is the only authority for active Ways and completion.
    for(const table of [L,O,J]){const r=await call(B+table);if(r.status!==200||!privateRow(r.body)||r.body.enabled!==true||r.body.rowSecurity!==true)stop(503,'schedule_journey_schema_not_ready');}
    const start=Date.parse(data.updatedAt);
    const records=[[L,rid,{passengerId:data.passengerId,driverId:data.driverId,destination:data.destination,createdAt:canonical(data.createdAt),acceptBy:new Date(start+60000).toISOString()}],[O,rid,{passengerId:data.passengerId,driverId:data.driverId,pickup:data.pickup,drop:data.drop}],[J,tripEventId(data.driverId,rid,'accepted'),{driverAccountId:data.driverId,requestId:rid,kind:'accepted',destination:data.destination,cashCents:-1,at:data.updatedAt}]];
    for(const [table,key,fields] of records){const r=await call(collection(table),'POST',{rowId:key,data:fields,permissions:[],transactionId:tx});if(r.status!==201)stop(r.status===409?409:503,'schedule_journey_conflict');}
   }
   const saved=old?await call(row(T,rid),'PATCH',{data,transactionId:tx}):await call(collection(T),'POST',{rowId:rid,data,permissions:[],transactionId:tx});if(saved.status!==(old?200:201))stop(saved.status===409?409:503,'schedule_result_unconfirmed');
   for(const owner of [data.passengerId,data.driverId]){const r=await call(row(S,owner),'PUT',{data:{revision:eventId},permissions:['read("user:'+owner+'")'],transactionId:tx});if(![200,201].includes(r.status))stop(503,'schedule_signal_unconfirmed');}
   const commit=await call('/tablesdb/transactions/'+tx,'PATCH',{commit:true});if(commit.status!==200||commit.body?.status!=='committed'){
    if(commit.status===409&&data.state==='accepted'){for(const slot of bookingSlots(data)){const reserved=await read(W,slot.id);if(reserved&&reserved.requestId!==rid)stop(409,'schedule_driver_busy');}}
    stop(commit.status===409?409:503,'schedule_result_unconfirmed');
   }
   const fresh=await read(T,rid);if(!validRow(fresh)||fresh.state!==data.state||canonical(fresh.updatedAt)!==data.updatedAt)stop(409,'schedule_refresh_required');return fresh;
  }catch(e){try{await call('/tablesdb/transactions/'+tx,'PATCH',{rollback:true});}catch{}throw e;}
 }
 try{
  const op=input?.op;if(!idOk(id)||!['scheduledRide.create','scheduledRide.list','scheduledRide.get','scheduledRide.accept','scheduledRide.decline','scheduledRide.cancel','scheduledRide.start'].includes(op))stop(400,'invalid_request');
  const p=await read('profiles',id);if(p?.accountStatus!=='active'||!['user','driver'].includes(p.role))stop(403,'access_denied');
  if(op==='scheduledRide.create'&&p.role!=='user'||['scheduledRide.accept','scheduledRide.decline','scheduledRide.start'].includes(op)&&p.role!=='driver')stop(403,'access_denied');
  for(const t of [T,E,S,W]){const r=await call(B+t);if(r.status!==200||!privateRow(r.body)||r.body.enabled!==true||r.body.rowSecurity!==true)stop(503,'schedule_schema_not_ready');}
  if(op==='scheduledRide.get'){
   if(!exact(input,['op','requestId'])||!ridOk(input.requestId))stop(400,'invalid_request');
   const r=await read(T,input.requestId);if(!validRow(r)||!(p.role==='user'&&r.passengerId===id||p.role==='driver'&&r.driverId===id))stop(403,'access_denied');
   const peer=await read('profiles',p.role==='user'?r.driverId:r.passengerId);
   if(peer?.accountStatus!=='active'||peer.role!==(p.role==='user'?'driver':'user')||!/^\+263\d{9}$/.test(phone(peer.phone)))stop(403,'access_denied');
   return reply(200,{ok:true,ride:await view(r),peerPhone:phone(peer.phone),peerName:String(peer.fullName||'').slice(0,128)});
  }
  if(op==='scheduledRide.list'){
   const has=Object.hasOwn(input,'cursor');if(!exact(input,has?['op','cursor']:['op'])||has&&!ridOk(input.cursor))stop(400,'invalid_request');const field=p.role==='user'?'passengerId':'driverId';
   if(has){const r=await read(T,input.cursor);if(!validRow(r)||r[field]!==id)stop(403,'access_denied');}
   const rows=await list(T,field,id,50,input.cursor);if(rows.some(r=>!validRow(r)))stop(503,'schedule_store_unavailable');
   return reply(200,{ok:true,rides:await Promise.all(rows.map(view)),nextCursor:rows.length===50?rows.at(-1).$id:null});
  }
  if(op==='scheduledRide.create'){
   if(!exact(input,createKeys)||!ridOk(input.requestId)||!/^\+263\d{9}$/.test(phone(input.driverPhone))||!text(input.pickupLabel,2,100)||!destinationOk(input.destination)||!coord(input.pickup)||!coord(input.drop)||!text(input.identification,0,200)||!date(input.pickupAt))stop(400,'invalid_schedule');
   const pickupAt=canonical(input.pickupAt),rid=input.requestId,old=await read(T,rid);
   const fields={pickupLabel:input.pickupLabel,pickup:input.pickup,destination:input.destination,drop:input.drop,pickupAt,identification:input.identification};
   if(old){if(!validRow(old)||old.passengerId!==id||Object.keys(fields).some(k=>k==='pickupAt'?canonical(old[k])!==fields[k]:old[k]!==fields[k]))stop(409,'schedule_request_conflict');const d=await read('profiles',old.driverId);if(phone(d?.phone)!==phone(input.driverPhone))stop(409,'schedule_request_conflict');return reply(200,{ok:true,ride:await view(old)});}
   if(await read(L,rid))stop(409,'schedule_request_conflict');
   if(Date.parse(pickupAt)<=now()||Date.parse(pickupAt)>now()+90*86400000)stop(400,'invalid_pickup_time');
   const drivers=await list('profiles','phone',phone(input.driverPhone),50);const matches=drivers.filter(d=>d.role==='driver'&&d.accountStatus==='active'&&d.$id!==id);if(matches.length!==1||drivers.length===50)stop(404,'scheduled_driver_unavailable');
   const driver=matches[0];if(!await eligibleDriver({id:driver.$id,request,server,now:now()}))stop(403,'driver_verification_required');
   // Bounded per-account history. Deliberately fail closed until pagination/rate limiting is extended.
   const recent=await list(T,'passengerId',id,100);if(recent.length>=100||recent.filter(r=>Date.parse(r.createdAt)>now()-86400000).length>=20)stop(429,'schedule_request_limit');
   const stamp=new Date(now()).toISOString();const data={...fields,passengerId:id,driverId:driver.$id,createdAt:stamp,updatedAt:stamp,state:'pending'};return reply(200,{ok:true,ride:await view(await persist(null,data,rid))});
  }
  if(!exact(input,['op','requestId','version'])||!ridOk(input.requestId)||!date(input.version))stop(400,'invalid_request');
  const old=await read(T,input.requestId);if(!validRow(old)||!(old.passengerId===id&&p.role==='user'||old.driverId===id&&p.role==='driver'))stop(403,'access_denied');
  const action=op.split('.')[1],state=scheduledTransition(old,action,id,now());if(state===old.state)return reply(200,{ok:true,ride:await view(old)});
  if(canonical(input.version)!==canonical(old.updatedAt))stop(409,'schedule_refresh_required');
  if(['accept','start'].includes(action)&&!await eligibleDriver({id,request,server,now:now()}))stop(403,'driver_verification_required');
  let startGuard;
  if(action==='start'){
   const passenger=await read('profiles',old.passengerId);if(passenger?.role!=='user'||passenger.accountStatus!=='active')stop(403,'schedule_passenger_unavailable');
   // Refuse if another trip is already open; existing Ways independently refuses multiple active trips.
   let cursor,open=new Set(),closed=new Set();for(let i=0;i<50;i++){const rows=await list(J,'driverAccountId',id,100,cursor);for(const r of rows){if(!ridOk(r.requestId)||!['accepted','completed','cancelled'].includes(r.kind))stop(503,'schedule_trip_invalid');(r.kind==='accepted'?open:closed).add(r.requestId);}if(rows.length<100)break;if(i===49)stop(503,'schedule_history_limit');cursor=rows.at(-1).$id;}
   if([...open].some(r=>!closed.has(r)))stop(409,'schedule_driver_on_trip');
   // Same driver and same completed-trip history means concurrent starts contend for one unique record.
   startGuard=hash('driver-start-guard-v1',id,[...closed].sort());
  }
  const data={...Object.fromEntries(storedKeys.map(k=>[k,old[k]])),state,updatedAt:new Date(Math.max(now(),Date.parse(old.updatedAt)+1)).toISOString()};
  const fresh=await persist(old,data,old.$id,startGuard);if(action==='start')await notifyWaysLifecycle({request,server,id,requestId:old.$id});return reply(200,{ok:true,ride:await view(fresh)});
 }catch(e){return fail(e?.status||503,e?.error||'schedule_service_unavailable');}
}
