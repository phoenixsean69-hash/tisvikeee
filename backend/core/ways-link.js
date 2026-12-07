// W02: immutable passenger/driver link. Tracking eligibility derives from SMS trip events.
import { randomBytes, createHash } from 'node:crypto';
import { handleDriverVehicle } from './driver-vehicle.js';
const B='/tablesdb/tisvike/tables/', T='ways_pickup_links', E='sms_driver_trip_events_v1', L='ways_latest_locations', S='ways_signals', O='online_pickups', D='online_pickup_decisions', A='private_ride_availability';
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(x);
const reqOk=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const privateRow=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
const phone=x=>String(x||'').replace(/[ ()-]/g,'').replace(/^0(\d{9})$/,'+263$1').replace(/^263(\d{9})$/,'+263$1');
const label=x=>typeof x==='string'&&/^[ -~]{2,64}$/.test(x)&&x===x.trim();
const hash=x=>createHash('sha256').update(x).digest('hex').slice(0,32);
const eventId=(owner,req,kind)=>hash(owner+':'+req+':'+kind);
const stop=(status,error)=>{throw {status,error};};
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
function store({request,server}){
 const call=(p,m='GET',d)=>request(p,server,m,d);
 const read=async(t,k)=>{const r=await call(B+t+'/rows/'+encodeURIComponent(k));if(r.status===404&&r.body?.type==='row_not_found')return null;if(r.status!==200||r.body?.$id!==k||!privateRow(r.body))stop(503,'ways_store_unavailable');return r.body;};
 const ready=async()=>{const r=await call(B+T);if(r.status!==200||!privateRow(r.body)||r.body?.enabled!==true||r.body?.rowSecurity!==true)stop(503,'ways_schema_not_ready');};
 const list=async(t,filters)=>{let out=[],cursor;for(let i=0;i<50;i++){const r=await call(B+t+'/rows?'+[...filters.map(([k,v])=>q('equal',k,[v])),q('orderAsc','$id',[]),q('limit',null,[100]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'));if(r.status!==200||!Array.isArray(r.body?.rows)||r.body.rows.length>100||r.body.rows.some(x=>!privateRow(x)||!idOk(x.$id)||filters.some(([k,v])=>x[k]!==v)))stop(503,'ways_store_unavailable');out.push(...r.body.rows);if(r.body.rows.length<100)return out;const next=r.body.rows.at(-1).$id;if(next===cursor)stop(503,'ways_store_unavailable');cursor=next;}stop(503,'ways_query_limit');};
 return {call,read,ready,list,request,server};
}
function validLink(r){return r&&reqOk(r.$id)&&idOk(r.passengerId)&&idOk(r.driverId)&&r.passengerId!==r.driverId&&label(r.destination)&&date(r.createdAt)&&date(r.acceptBy)&&Date.parse(r.acceptBy)>Date.parse(r.createdAt);}
// An unlinked SMS pickup remains an ordinary private pickup; linked IDs cannot be accepted by a different account.
export async function checkWaysAcceptance({request,server,id,requestId,destination,now=Date.now}){
 const s=store({request,server}),r=await s.read(T,requestId);if(!r)return;
 await s.ready();if(!validLink(r))stop(503,'ways_invalid_link');
 if(r.driverId!==id||r.destination!==destination)stop(403,'ways_pickup_not_assigned');
 const passenger=await s.read('profiles',r.passengerId);if(passenger?.role!=='user'||passenger.accountStatus!=='active')stop(403,'ways_passenger_unavailable');
 const accepted=await s.read(E,eventId(id,requestId,'accepted'));
 if(!accepted&&Date.parse(r.acceptBy)<=now())stop(409,'ways_pickup_expired');
 const online=await s.read(O,requestId);if(online){if(online.driverId!==id||online.passengerId!==r.passengerId)stop(503,'ways_invalid_link');if(!accepted){if(!await verified(s,id,now))stop(403,'driver_verification_required');await decide(s,requestId,'accepted');}}
}
async function active(s,r,now){
 if(!validLink(r))stop(503,'ways_invalid_link');
 const [a,t,p,d]=await Promise.all([s.read(E,eventId(r.driverId,r.$id,'accepted')),s.read(E,eventId(r.driverId,r.$id,'terminal')),s.read('profiles',r.passengerId),s.read('profiles',r.driverId)]);
 if(!a||t||p?.role!=='user'||p.accountStatus!=='active'||d?.role!=='driver'||d.accountStatus!=='active')return null;
 if(a.driverAccountId!==r.driverId||a.requestId!==r.$id||a.kind!=='accepted'||a.destination!==r.destination||!date(a.at)||Date.parse(a.at)<Date.parse(r.createdAt)||Date.parse(a.at)>Date.parse(r.acceptBy))return null;
 // Fail closed for abandoned trips; later W03 will use the same authorisation check on each location read/write.
 if(now()-Date.parse(a.at)>=24*60*60*1000)return null;
 return {requestId:r.$id,destination:r.destination,acceptedAt:a.at,passengerName:String(p.fullName||'').slice(0,128),driverName:String(d.fullName||'').slice(0,128)};
}
// Notifications contain no trip identifiers or GPS. Only the affected account may read its signal.
async function signalOwner(s,owner){if(!idOk(owner))return;const result=await s.call(B+'ride_signals/rows/'+encodeURIComponent(owner),'PUT',{data:{revision:randomBytes(16).toString('hex')},permissions:['read("user:'+owner+'")']});if(![200,201].includes(result.status))stop(503,'ways_signal_unconfirmed');}
async function signal(s,passengerId,table=S){
 const rel=await s.list('trusted_relationships',[['userId',passengerId]]);
 const targets=[...new Set(rel.filter(r=>r.status==='active'&&idOk(r.trustedUserId)).map(r=>r.trustedUserId))];
 await Promise.all(targets.map(async owner=>{const result=await s.call(B+table+'/rows/'+encodeURIComponent(owner),'PUT',{data:{revision:randomBytes(16).toString('hex')},permissions:['read("user:'+owner+'")']});if(![200,201].includes(result.status))stop(503,'ways_signal_unconfirmed');}));
}
export async function notifyWaysLifecycle({request,server,id,requestId}){
 // SMS accounting must not fail when an optional notification fails. Receiver revalidation covers missed signals.
 try{const s=store({request,server}),r=await s.read(T,requestId);if(r&&validLink(r)&&r.driverId===id){const terminal=await s.read(E,eventId(id,requestId,'terminal'));if(terminal){try{await s.call(B+L+'/rows/'+requestId,'DELETE');}catch(_){}}await Promise.allSettled([signal(s,r.passengerId),signal(s,r.passengerId,'ride_signals'),signalOwner(s,r.passengerId),signalOwner(s,r.driverId)]);}}catch(_){}
}
const validFix=(lat,lon,accuracy)=>Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lon)&&Math.abs(lon)<=180&&Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=10000;
function decodeFix(r){if(!r)return null;const lat=Number(r.latitude),lon=Number(r.longitude),accuracy=Number(r.accuracy);if(!validFix(lat,lon,accuracy)||!date(r.observedAt)||!date(r.receivedAt))stop(503,'ways_invalid_location');return {lat,lon,accuracy,observedAt:r.observedAt,receivedAt:r.receivedAt};}
async function requireLocationTable(s){const r=await s.call(B+L);if(r.status!==200||r.body?.enabled!==true||r.body?.rowSecurity!==true||!privateRow(r.body))stop(503,'ways_schema_not_ready');}
export async function handleWaysLink({input,id,server,request,reply,fail,now=Date.now,newId=()=>randomBytes(16).toString('hex'),recordReportFix}){
 const s=store({request,server});try{
  const op=input?.op,expected=op==='ways.request.create'?'destination,driverPhone,op':op==='ways.location.publish'?'accuracy,lat,lon,observedAt,op,requestId':'op';
  if(!idOk(id)||!input||Array.isArray(input)||!['ways.request.create','ways.journeys.list','ways.driver.active','ways.location.publish','ways.monitor.list'].includes(op)||Object.keys(input).sort().join(',')!==expected)stop(400,'invalid_request');
  const p=await s.read('profiles',id);if(p?.accountStatus!=='active'||p.role!==({ 'ways.request.create':'user','ways.journeys.list':'trusted_user','ways.driver.active':'driver','ways.location.publish':'driver','ways.monitor.list':'trusted_user'}[op]))stop(403,'access_denied');await s.ready();
  if(op==='ways.request.create'){
   const number=phone(input.driverPhone);if(!/^\+263\d{9}$/.test(number)||!label(input.destination))stop(400,'invalid_request');
   // Phone is an address book selector, not proof of identity. Actual acceptance also requires possession of the random SMS request ID and the assigned authenticated account.
   const profiles=await s.list('profiles',[]),drivers=profiles.filter(x=>x.role==='driver'&&x.accountStatus==='active'&&phone(x.phone)===number);
   if(drivers.length!==1)return reply(200,{ok:true,linked:false});
   const recent=(await s.list(T,[['passengerId',id]])).filter(x=>date(x.createdAt)&&now()-Date.parse(x.createdAt)<86400000);if(recent.length>=20)stop(429,'ways_request_limit');
   const rid=newId();if(!reqOk(rid))stop(503,'ways_store_unavailable');const data={passengerId:id,driverId:drivers[0].$id,destination:input.destination,createdAt:new Date(now()).toISOString(),acceptBy:new Date(now()+21600000).toISOString()};
   const result=await s.call(B+T+'/rows','POST',{rowId:rid,data,permissions:[]});if(result.status!==201)stop(503,'ways_request_unconfirmed');return reply(200,{ok:true,linked:true,requestId:rid});
  }
  if(op==='ways.location.publish'){
   if(!reqOk(input.requestId)||!validFix(input.lat,input.lon,input.accuracy)||!date(input.observedAt)||Date.parse(input.observedAt)>now()+5000||now()-Date.parse(input.observedAt)>60000)stop(400,'ways_invalid_fix');
   const link=await s.read(T,input.requestId);if(!link||link.driverId!==id||!await active(s,link,now))stop(403,'ways_tracking_ended');
   const events=await s.list(E,[['driverAccountId',id]]);const terminal=new Set(events.filter(e=>e.kind==='completed'||e.kind==='cancelled').map(e=>e.requestId));const open=events.filter(e=>e.kind==='accepted'&&!terminal.has(e.requestId));if(open.length!==1||open[0].requestId!==input.requestId)stop(409,'ways_multiple_active_trips');
   await requireLocationTable(s);
   const old=await s.read(L,input.requestId);
   if(old&&now()-Date.parse(old.receivedAt)<8000)return reply(200,{ok:true,stored:false});
   if(old&&Date.parse(old.observedAt)>=Date.parse(input.observedAt))return reply(200,{ok:true,stored:false});
   const data={latitude:String(input.lat),longitude:String(input.lon),accuracy:String(input.accuracy),observedAt:new Date(Date.parse(input.observedAt)).toISOString(),receivedAt:new Date(now()).toISOString()};
   const result=await s.call(B+L+'/rows/'+input.requestId,'PUT',{data,permissions:[]});if(![200,201].includes(result.status))stop(503,'ways_location_unconfirmed');
   // Readers independently verify active trip and relationship on every retrieval. A racing completion cannot expose a stored fix.
   if(!await active(s,link,now)){try{await s.call(B+L+'/rows/'+input.requestId,'DELETE');}catch(_){}stop(403,'ways_tracking_ended');}
   if(recordReportFix){try{await recordReportFix({request,server,requestId:input.requestId,data});}catch(_){/* Preserve live tracking if archive is temporarily unavailable. */}}
   try{await signal(s,link.passengerId);}catch(_){}
   return reply(200,{ok:true,stored:true});
  }
  if(op==='ways.monitor.list')await requireLocationTable(s);
  let rows=[];
  if(op==='ways.driver.active')rows=await s.list(T,[['driverId',id]]);
  else {const rel=await s.list('trusted_relationships',[['trustedUserId',id]]);for(const r of rel){if(r.status==='active'&&idOk(r.userId)&&r.userId!==id)rows.push(...await s.list(T,[['passengerId',r.userId]]));}}
  const journeys=[];for(const r of rows){const j=await active(s,r,now);if(!j)continue;if(op==='ways.monitor.list'){
   const fix=decodeFix(await s.read(L,r.$id));
   // Revalidate after reading location, including revoked relationships and terminal trip events.
   const rel=await s.list('trusted_relationships',[['trustedUserId',id]]);if(!rel.some(x=>x.status==='active'&&x.userId===r.passengerId)||!await active(s,r,now))continue;
   journeys.push({...j,location:fix});
  }else journeys.push(j);}

  return reply(200,{ok:true,journeys});
 }catch(e){return fail(e?.status||503,e?.error||'ways_service_unavailable');}
}

// Internet delivery shares the existing pickup link and accounting event IDs.
const onlineFields=['op','requestId','driverPhone','destination','pickup','drop'];
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...keys].sort().join(',');
const coordinateText=x=>typeof x==='string'&&x.length<=64&&/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(x)&&x.split(',').map(Number).every((n,i)=>Number.isFinite(n)&&Math.abs(n)<=(i===0?90:180));
async function schema(s,t){const r=await s.call(B+t);if(r.status!==200||!privateRow(r.body)||r.body.enabled!==true||r.body.rowSecurity!==true)stop(503,'online_ride_schema_not_ready');}
async function verified(s,id,now){let result=null;await handleDriverVehicle({input:{op:'vehicle.get'},id,server:s.server,request:s.request,reply:(status,body)=>{result={status,...body};},fail:(status,error)=>{result={status,error};}});if(result?.status===503)stop(503,'driver_verification_unconfirmed');return result?.status===200&&!!result.vehicle&&Date.parse(result.vehicle.licenceExpiresAt)>now();}
async function decide(s,rid,choice){let old=await s.read(D,rid);if(!old){const r=await s.call(B+D+'/rows','POST',{rowId:rid,data:{choice},permissions:[]});if(r.status!==201&&r.status!==409)stop(503,'ride_decision_unconfirmed');old=await s.read(D,rid);}if(old?.choice!==choice)stop(409,'ride_already_'+(old?.choice||'decided'));return old;}
async function rideStatus(s,link,now){const [accepted,terminal,decision]=await Promise.all([s.read(E,eventId(link.driverId,link.$id,'accepted')),s.read(E,eventId(link.driverId,link.$id,'terminal')),s.read(D,link.$id)]);if(terminal)return terminal.kind;if(accepted)return 'accepted';if(decision?.choice==='declined')return 'declined';if(Date.parse(link.acceptBy)<=now())return 'expired';return 'pending';}
export async function handleOnlineRide({input,id,server,request,reply,fail,now=Date.now}){
 const s=store({request,server});try{
  if(!idOk(id)||!input||typeof input.op!=='string')stop(400,'invalid_request');
  const op=input.op,role=op==='onlineRide.create'||op==='onlineRide.status'?'user':'driver';
  const p=await s.read('profiles',id);if(p?.role!==role||p.accountStatus!=='active')stop(403,'access_denied');
  await s.ready();for(const t of [O,D,A,'ride_signals'])await schema(s,t);
  if(op==='onlineRide.availability.get'||op==='onlineRide.availability.set'){
   const set=op.endsWith('.set');if(!exact(input,set?['op','available']:['op'])||set&&typeof input.available!=='boolean')stop(400,'invalid_request');
   const eligible=await verified(s,id,now);if(set){if(input.available&&!eligible)stop(403,'driver_verification_required');const r=await s.call(B+A+'/rows/'+id,'PUT',{data:{state:input.available?'on':'off'},permissions:[]});if(![200,201].includes(r.status))stop(503,'availability_write_unconfirmed');}
   const a=await s.read(A,id);return reply(200,{ok:true,eligible,available:eligible&&a?.state!=='off'});
  }
  if(op==='onlineRide.create'){
   if(!exact(input,onlineFields)||!reqOk(input.requestId)||!label(input.destination)||!(input.pickup==='UNKNOWN'||coordinateText(input.pickup))||!coordinateText(input.drop)||!/^\+263\d{9}$/.test(phone(input.driverPhone)))stop(400,'invalid_request');
   const rid=input.requestId;let link=await s.read(T,rid),metadata=await s.read(O,rid);
   if(link&&(link.passengerId!==id||link.destination!==input.destination))stop(409,'ride_request_conflict');
   if(metadata){if(!link||metadata.passengerId!==id||metadata.driverId!==link.driverId||metadata.pickup!==input.pickup||metadata.drop!==input.drop)stop(409,'ride_request_conflict');await signalOwner(s,link.driverId).catch(()=>{});return reply(200,{ok:true,delivered:true,requestId:rid,status:await rideStatus(s,link,now)});}
   const number=phone(input.driverPhone),drivers=(await s.list('profiles',[])).filter(x=>x.role==='driver'&&x.accountStatus==='active'&&phone(x.phone)===number);
   if(drivers.length!==1)return reply(200,{ok:true,delivered:false,reason:'driver_not_registered'});
   const driver=drivers[0];if(link&&link.driverId!==driver.$id)stop(409,'ride_request_conflict');
   if(!await verified(s,driver.$id,now))return reply(200,{ok:true,delivered:false,reason:'driver_verification_required'});
   if((await s.read(A,driver.$id))?.state==='off')return reply(200,{ok:true,delivered:false,reason:'driver_off_duty'});
   if(!link){const recent=(await s.list(T,[['passengerId',id]])).filter(x=>date(x.createdAt)&&now()-Date.parse(x.createdAt)<86400000);if(recent.length>=20)stop(429,'ways_request_limit');const data={passengerId:id,driverId:driver.$id,destination:input.destination,createdAt:new Date(now()).toISOString(),acceptBy:new Date(now()+21600000).toISOString()};const r=await s.call(B+T+'/rows','POST',{rowId:rid,data,permissions:[]});if(![201,409].includes(r.status))stop(503,'ways_request_unconfirmed');link=await s.read(T,rid);}
   if(!validLink(link)||link.passengerId!==id||link.driverId!==driver.$id||link.destination!==input.destination)stop(409,'ride_request_conflict');
   const data={passengerId:id,driverId:driver.$id,pickup:input.pickup,drop:input.drop};const r=await s.call(B+O+'/rows','POST',{rowId:rid,data,permissions:[]});if(![201,409].includes(r.status))stop(503,'online_request_unconfirmed');metadata=await s.read(O,rid);if(!metadata||Object.keys(data).some(k=>data[k]!==metadata[k]))stop(409,'ride_request_conflict');
   await signalOwner(s,driver.$id).catch(()=>{});return reply(200,{ok:true,delivered:true,requestId:rid,status:await rideStatus(s,link,now)});
  }
  if(op==='onlineRide.status'){
   if(!exact(input,['op','requestId'])||!reqOk(input.requestId))stop(400,'invalid_request');const r=await s.read(T,input.requestId);if(!r)return reply(200,{ok:true,status:'unlinked'});if(r.passengerId!==id)stop(403,'access_denied');return reply(200,{ok:true,status:await rideStatus(s,r,now)});
  }
  if(op==='onlineRide.list'){
   if(!exact(input,['op']))stop(400,'invalid_request');if(!await verified(s,id,now))return reply(200,{ok:true,requests:[]});const rows=await s.list(O,[['driverId',id]]),requests=[];
   for(const m of rows){const link=await s.read(T,m.$id);if(!validLink(link)||link.driverId!==id||link.passengerId!==m.passengerId)stop(503,'ways_invalid_link');const status=await rideStatus(s,link,now);if(!['pending','accepted'].includes(status))continue;const passenger=await s.read('profiles',link.passengerId);if(passenger?.role!=='user'||passenger.accountStatus!=='active')continue;requests.push({id:link.$id,channel:'online',state:status==='pending'?'new':'accepted',receivedAt:Date.parse(link.createdAt),sender:phone(passenger.phone),passengerName:String(passenger.fullName||'').slice(0,128),pickup:m.pickup,drop:m.drop,destination:link.destination});}
   return reply(200,{ok:true,requests});
  }
  if(op==='onlineRide.decline'){
   if(!exact(input,['op','requestId'])||!reqOk(input.requestId))stop(400,'invalid_request');const r=await s.read(T,input.requestId),m=await s.read(O,input.requestId);if(!m){if(r&&r.driverId!==id)stop(403,'access_denied');return reply(200,{ok:true,handled:false});}if(!r||r.driverId!==id||m.driverId!==id)stop(403,'access_denied');const status=await rideStatus(s,r,now);if(!['pending','declined'].includes(status))stop(409,'ride_already_'+status);await decide(s,r.$id,'declined');await Promise.allSettled([signalOwner(s,r.passengerId),signalOwner(s,id)]);return reply(200,{ok:true,handled:true,status:'declined'});
  }
  stop(400,'invalid_request');
 }catch(e){return fail(e?.status||503,e?.error||'online_ride_service_unavailable');}
}
