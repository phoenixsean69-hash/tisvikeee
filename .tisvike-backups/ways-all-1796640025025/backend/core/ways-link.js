// W02: immutable passenger/driver link. Tracking eligibility derives from SMS trip events.
import { randomBytes, createHash } from 'node:crypto';
const B='/tablesdb/tisvike/tables/', T='ways_pickup_links', E='sms_driver_trip_events_v1';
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
 return {call,read,ready,list};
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
export async function handleWaysLink({input,id,server,request,reply,fail,now=Date.now,newId=()=>randomBytes(16).toString('hex')}){
 const s=store({request,server});try{
  const op=input?.op,expected=op==='ways.request.create'?'destination,driverPhone,op':'op';
  if(!idOk(id)||!input||Array.isArray(input)||!['ways.request.create','ways.journeys.list','ways.driver.active'].includes(op)||Object.keys(input).sort().join(',')!==expected)stop(400,'invalid_request');
  const p=await s.read('profiles',id);if(p?.accountStatus!=='active'||p.role!==({ 'ways.request.create':'user','ways.journeys.list':'trusted_user','ways.driver.active':'driver'}[op]))stop(403,'access_denied');await s.ready();
  if(op==='ways.request.create'){
   const number=phone(input.driverPhone);if(!/^\+263\d{9}$/.test(number)||!label(input.destination))stop(400,'invalid_request');
   // Phone is an address book selector, not proof of identity. Actual acceptance also requires possession of the random SMS request ID and the assigned authenticated account.
   const profiles=await s.list('profiles',[]),drivers=profiles.filter(x=>x.role==='driver'&&x.accountStatus==='active'&&phone(x.phone)===number);
   if(drivers.length!==1)return reply(200,{ok:true,linked:false});
   const recent=(await s.list(T,[['passengerId',id]])).filter(x=>date(x.createdAt)&&now()-Date.parse(x.createdAt)<86400000);if(recent.length>=20)stop(429,'ways_request_limit');
   const rid=newId();if(!reqOk(rid))stop(503,'ways_store_unavailable');const data={passengerId:id,driverId:drivers[0].$id,destination:input.destination,createdAt:new Date(now()).toISOString(),acceptBy:new Date(now()+21600000).toISOString()};
   const result=await s.call(B+T+'/rows','POST',{rowId:rid,data,permissions:[]});if(result.status!==201)stop(503,'ways_request_unconfirmed');return reply(200,{ok:true,linked:true,requestId:rid});
  }
  let rows=[];
  if(op==='ways.driver.active')rows=await s.list(T,[['driverId',id]]);
  else {const rel=await s.list('trusted_relationships',[['trustedUserId',id]]);for(const r of rel){if(r.status==='active'&&idOk(r.userId)&&r.userId!==id)rows.push(...await s.list(T,[['passengerId',r.userId]]));}}
  const journeys=[];for(const r of rows){const j=await active(s,r,now);if(j)journeys.push(j);}
  return reply(200,{ok:true,journeys});
 }catch(e){return fail(e?.status||503,e?.error||'ways_service_unavailable');}
}
