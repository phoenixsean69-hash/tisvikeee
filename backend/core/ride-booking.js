// Additive Safe Ride lifecycle. No payment or automatic dispatch.
import {createHash} from 'node:crypto';
import {handlePickupDiscovery} from './pickup-discovery.js';
const BASE='/tablesdb/tisvike/tables/';
const RIDES='ride_bookings_v1', EVENTS='ride_events_v1';
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(x);
const name=x=>typeof x==='string'?x.trim().slice(0,128):'';
const coord=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180;
const hash=x=>createHash('sha256').update(x).digest('hex').slice(0,32);
const closed=new Set(['completed','declined','cancelled','expired']);
const states=new Set(['requested','accepted','arrived','in_progress',...closed]);
const privateAcl=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
const exact=(input,keys)=>Object.keys(input).sort().join(',')===keys.sort().join(',');
const fields=['id','state','pickupName','pickupLat','pickupLon','destination','destLat','destLon','driverName','vehicle','plate','passengerName','expiresAt','createdAt','updatedAt'];
export function transition(state,role,action,expired){
 if(state==='requested'&&expired)return ['cancel','decline','expire'].includes(action)?'expired':null;
 if(action==='cancel'&&['requested','accepted','arrived'].includes(state))return 'cancelled';
 if(role!=='driver')return null;
 return ({'requested:accept':'accepted','requested:decline':'declined','accepted:arrive':'arrived','arrived:start':'in_progress','in_progress:complete':'completed'})[state+':'+action]||null;
}
const publicRide=r=>Object.fromEntries(fields.map(k=>[k,k==='id'?r.$id:r[k]]));
export async function handleRideBooking({input,id,server,request,reply,fail,now=Date.now}){
 const stop=(status,error)=>{throw {status,error};};
 const call=(p,m='GET',d)=>request(p,server,m,d);
 const row=(t,k)=>BASE+t+'/rows/'+encodeURIComponent(k);
 const read=async(t,k)=>{const r=await call(row(t,k));if(r.status===404&&r.body?.type==='row_not_found')return null;if(r.status!==200||r.body?.$id!==k)stop(503,'ride_store_unavailable');return r.body;};
 const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
 async function ready(t,requiredIndexes=[]){const r=await call(BASE+t);if(r.status!==200||r.body?.enabled!==true||r.body?.rowSecurity!==true||!privateAcl(r.body))stop(503,'ride_schema_not_ready');for(const [key,type,attributes] of requiredIndexes){const idx=await call(BASE+t+'/indexes/'+key);if(idx.status!==200||idx.body?.status!=='available'||idx.body?.type!==type||JSON.stringify(idx.body?.attributes)!==JSON.stringify(attributes))stop(503,'ride_schema_not_ready');}}
 async function available(passengerId,driverId,pointId){let outcome;await handlePickupDiscovery({input:{op:'ride.pickups'},id:passengerId,server,request,reply:(status,body)=>{outcome={status,body}},fail:(status,error)=>{outcome={status,error}},now});if(outcome?.status!==200)stop(503,'availability_unconfirmed');const point=outcome.body.points.find(p=>p.id===pointId),driver=point?.drivers.find(d=>d.id===driverId);if(!driver)stop(409,'driver_not_available');return {point,driver};}
 async function commitTransition(r,next){const tr=await call('/tablesdb/transactions','POST',{});if(tr.status!==201||!idOk(tr.body?.$id))stop(503,'ride_transaction_unavailable');const tx=tr.body.$id;try{
   const eventId=hash(r.$id+':'+r.state),data={rideId:r.$id,fromState:r.state,toState:next,actor:id,at:new Date(now()).toISOString()};
   let a=await call(BASE+EVENTS+'/rows','POST',{rowId:eventId,data,permissions:[],transactionId:tx});if(a.status!==201)stop(a.status===409?409:503,'ride_changed_refresh');
   const changes={state:next,updatedAt:data.at,...(closed.has(next)?{activePassenger:'done-'+r.$id,activeDriver:'done-'+r.$id}:{})};
   a=await call(row(RIDES,r.$id),'PATCH',{data:changes,transactionId:tx});if(a.status!==200)stop(a.status===409?409:503,'ride_changed_refresh');
   a=await call('/tablesdb/transactions/'+tx,'PATCH',{commit:true});if(a.status!==200||a.body?.status!=='committed')stop(a.status===409?409:503,'ride_result_unconfirmed');
   const confirmed=await read(RIDES,r.$id);if(!confirmed||confirmed.state!==next)stop(503,'ride_result_unconfirmed');return confirmed;
  }catch(e){try{await call('/tablesdb/transactions/'+tx,'PATCH',{rollback:true});}catch(_){}throw e;}}
 try{
  if(!idOk(id)||!input||typeof input!=='object'||Array.isArray(input))stop(400,'invalid_request');
  const op=input.op;if(!['ride.list','ride.request','ride.action'].includes(op))stop(400,'invalid_request');
  const p=await read('profiles',id);if(!p||p.accountStatus!=='active'||!['user','driver'].includes(p.role))stop(403,'access_denied');
  await ready(RIDES,[['active_passenger','unique',['activePassenger']],['active_driver','unique',['activeDriver']],['passenger_history','key',['passengerId']],['driver_history','key',['driverAccountId']]]);await ready(EVENTS);
  if(op==='ride.list'){
   if(!exact(input,['op']))stop(400,'invalid_request');
   const key=p.role==='user'?'passengerId':'driverAccountId';const res=await call(BASE+RIDES+'/rows?'+[q('equal',key,[id]),q('orderDesc','$createdAt',[]),q('limit',null,[50])].join('&'));
   if(res.status!==200||!Array.isArray(res.body?.rows)||res.body.rows.some(r=>r[key]!==id||!privateAcl(r)||!states.has(r.state)))stop(503,'ride_store_unavailable');
   return reply(200,{ok:true,rides:res.body.rows.map(publicRide)});
  }
  if(op==='ride.request'){
   if(p.role!=='user')stop(403,'access_denied');
   if(!exact(input,['op','requestKey','driverId','pointId','destination','destLat','destLon'])||!idOk(input.requestKey)||!idOk(input.driverId)||!idOk(input.pointId)||name(input.destination).length<2||!coord(input.destLat,input.destLon))stop(400,'invalid_request');
   const rideId=hash(id+':'+input.requestKey),previous=await read(RIDES,rideId);
   if(previous){if(!privateAcl(previous)||previous.passengerId!==id||previous.driverId!==input.driverId||previous.pointId!==input.pointId||previous.destination!==name(input.destination)||previous.destLat!==input.destLat||previous.destLon!==input.destLon)stop(409,'request_key_conflict');return reply(200,{ok:true,ride:publicRide(previous)});}
   const {point,driver}=await available(id,input.driverId,input.pointId);const d=await read('drivers',driver.id),location=await read('pickup_points',point.id);
   if(!idOk(d?.accountId)||!coord(location?.latitude,location?.longitude)||location?.active!==true||location.archived===true||d.archived===true||d.pickupPointId!==point.id||d.displayName!==driver.name||d.plate!==driver.plate||!name(p.fullName))stop(409,'availability_changed');
   const stamp=new Date(now()).toISOString(),data={passengerId:id,driverAccountId:d.accountId,driverId:driver.id,pointId:point.id,activePassenger:'active-'+id,activeDriver:'active-'+d.accountId,state:'requested',pickupName:point.name,pickupLat:location.latitude,pickupLon:location.longitude,destination:name(input.destination),destLat:input.destLat,destLon:input.destLon,driverName:driver.name,vehicle:driver.vehicle,plate:driver.plate,passengerName:name(p.fullName),expiresAt:new Date(now()+120000).toISOString(),createdAt:stamp,updatedAt:stamp};
   const created=await call(BASE+RIDES+'/rows','POST',{rowId:rideId,data,permissions:[]});if(created.status!==201){const found=await read(RIDES,rideId);if(found&&privateAcl(found)&&found.passengerId===id&&found.driverId===driver.id&&found.pointId===point.id&&found.destination===data.destination&&found.destLat===data.destLat&&found.destLon===data.destLon)return reply(200,{ok:true,ride:publicRide(found)});stop(created.status===409?409:503,created.status===409?'active_ride_exists':'ride_result_unconfirmed');}
   const saved=await read(RIDES,rideId);if(!saved||saved.passengerId!==id||saved.driverAccountId!==d.accountId||!privateAcl(saved))stop(503,'ride_result_unconfirmed');return reply(200,{ok:true,ride:publicRide(saved)});
  }
  if(!exact(input,['op','rideId','action','expectedState'])||!idOk(input.rideId)||!states.has(input.expectedState)||typeof input.action!=='string')stop(400,'invalid_request');
  const r=await read(RIDES,input.rideId);if(!r||!privateAcl(r)||(p.role==='user'?r.passengerId!==id:r.driverAccountId!==id))stop(403,'access_denied');
  if(r.state!==input.expectedState)stop(409,'ride_changed_refresh');
  const next=transition(r.state,p.role,input.action,Date.parse(r.expiresAt)<=now());if(!next)stop(409,'invalid_ride_transition');
  if(next==='accepted')await available(r.passengerId,r.driverId,r.pointId);
  if(next==='in_progress'){const d=await read('drivers',r.driverId),e=await read('driver_identity',r.driverId),a=await read('driver_availability',id);if(d?.accountId!==id||d.archived===true||!e?.reviewedBy||!(Date.parse(e.licenceExpiresAt)>now())||a?.approved!==true)stop(403,'driver_not_eligible');}
  return reply(200,{ok:true,ride:publicRide(await commitTransition(r,next))});
 }catch(e){return fail(e?.status||503,e?.error||'ride_service_unavailable');}
}
