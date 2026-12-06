// Private, participant-confirmed cash fare accounting. No payment gateway or automatic debits.
import {createHash} from 'node:crypto';
const BASE='/tablesdb/tisvike/tables/';
const idOk=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(x);
const acl=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
const hash=x=>createHash('sha256').update(x).digest('hex').slice(0,32);
const exact=(x,ks)=>Object.keys(x).sort().join(',')===ks.sort().join(',');
export function splitFare(cents){if(!Number.isSafeInteger(cents)||cents<100||cents>100000)throw Error('invalid_fare');const commission=Math.floor((cents*15+50)/100);return {currency:'USD',grossCents:cents,commissionCents:commission,driverCents:cents-commission};}
export const PLANS={premium:{monthlyCents:100,currency:'USD'},venue:{monthlyCents:300,currency:'USD'}};
export function subscriptionActive(row,now){return !!row&&row.status==='active'&&Number.isFinite(Date.parse(row.expiresAt))&&Date.parse(row.expiresAt)>now&&Object.hasOwn(PLANS,row.plan);}
export async function handleCommerce({input,id,server,request,reply,fail,now=Date.now}){
 const stop=(status,error)=>{throw {status,error};};
 const call=(p,m='GET',d)=>request(p,server,m,d);
 const row=(t,k)=>BASE+t+'/rows/'+encodeURIComponent(k);
 async function read(t,k){const r=await call(row(t,k));if(r.status===404&&r.body?.type==='row_not_found')return null;if(r.status!==200||r.body?.$id!==k||!acl(r.body))stop(503,'commerce_store_unavailable');return r.body;}
 async function ready(t){const r=await call(BASE+t);if(r.status!==200||r.body?.enabled!==true||r.body?.rowSecurity!==true||!acl(r.body))stop(503,'commerce_schema_not_ready');}
 async function create(t,k,data){const result=await call(BASE+t+'/rows','POST',{rowId:k,data,permissions:[]});if(![201,409].includes(result.status))stop(503,'commerce_result_unconfirmed');const found=await read(t,k);if(!found||Object.entries(data).some(([a,b])=>a!=='recordedAt'&&found[a]!==b))stop(409,'commerce_conflict');return found;}
 const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
 async function fareView(ride){const quote=await read('ride_fares_v1',ride.$id);if(!quote)return {quote:null,passengerConfirmed:false,driverConfirmed:false};const [p,d]=await Promise.all(['user','driver'].map(role=>read('ride_cash_confirmations_v1',hash(ride.$id+':'+role))));const accepted=await read('ride_cash_confirmations_v1',hash(ride.$id+':fare_accept'));if(quote.rideId!==ride.$id||quote.passengerId!==ride.passengerId||quote.driverAccountId!==ride.driverAccountId)stop(503,'commerce_store_unavailable');const check=(x,kind,actor)=>!x||(x.rideId===ride.$id&&x.actorId===actor&&x.kind===kind);if(!check(p,'user',ride.passengerId)||!check(d,'driver',ride.driverAccountId)||!check(accepted,'fare_accept',ride.passengerId)||(p||d)&&!accepted)stop(503,'commerce_store_unavailable');return {quote:splitFare(quote.grossCents),fareAccepted:!!accepted,passengerConfirmed:!!p,driverConfirmed:!!d,cashReportedByBoth:!!accepted&&!!p&&!!d};}
 try{
  if(!idOk(id)||!input||typeof input!=='object'||Array.isArray(input))stop(400,'invalid_request');
  const p=await read('profiles',id);if(!p||p.accountStatus!=='active'||!['user','driver'].includes(p.role))stop(403,'access_denied');
  if(input.op==='commerce.subscription'){
    if(!exact(input,['op']))stop(400,'invalid_request');await ready('service_subscriptions_v1');const sub=await read('service_subscriptions_v1',hash('premium:'+id));return reply(200,{ok:true,plans:PLANS,subscription:sub&&sub.subjectId===id&&sub.plan==='premium'?{plan:sub.plan,expiresAt:sub.expiresAt,active:subscriptionActive(sub,now())}:null});
  }
  await ready('ride_fares_v1');await ready('ride_cash_confirmations_v1');
  if(input.op==='commerce.earnings'){
    if(p.role!=='driver'||!exact(input,['op']))stop(403,'access_denied');
    let total=0,fee=0,net=0,count=0,cursor=null;for(let page=0;page<100;page++){
      const r=await call(BASE+'ride_fares_v1/rows?'+[q('equal','driverAccountId',[id]),q('orderAsc','$id',[]),q('limit',null,[100]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'));
      if(r.status!==200||!Array.isArray(r.body?.rows))stop(503,'commerce_store_unavailable');for(const x of r.body.rows){if(!acl(x)||x.driverAccountId!==id||!idOk(x.$id))stop(503,'commerce_store_unavailable');const ride=await read('ride_bookings_v1',x.$id);if(!ride||ride.driverAccountId!==id||ride.state!=='completed')continue;const v=await fareView(ride);if(v.cashReportedByBoth){count++;total+=v.quote.grossCents;fee+=v.quote.commissionCents;net+=v.quote.driverCents;}}
      if(r.body.rows.length<100)return reply(200,{ok:true,completedCashReportedTrips:count,grossCents:total,commissionCents:fee,driverCents:net,currency:'USD'});cursor=r.body.rows.at(-1).$id;
    }stop(503,'commerce_scan_limit');
  }
  if(!['commerce.fare','commerce.propose','commerce.accept','commerce.cash'].includes(input.op)||!idOk(input.rideId)||!exact(input,input.op==='commerce.propose'?['op','rideId','grossCents']:['op','rideId']))stop(400,'invalid_request');
  const ride=await read('ride_bookings_v1',input.rideId);if(!ride||(p.role==='driver'?ride.driverAccountId!==id:ride.passengerId!==id))stop(403,'access_denied');
  if(input.op==='commerce.propose'){
    if(p.role!=='driver'||!['requested','accepted','arrived'].includes(ride.state)||Date.parse(ride.expiresAt)<=now()&&ride.state==='requested')stop(409,'fare_not_available');let split;try{split=splitFare(input.grossCents);}catch(_){stop(400,'invalid_fare');}
    await create('ride_fares_v1',ride.$id,{rideId:ride.$id,driverAccountId:id,passengerId:ride.passengerId,grossCents:split.grossCents,recordedAt:new Date(now()).toISOString()});
  }else if(input.op==='commerce.accept'){
    if(p.role!=='user'||!['requested','accepted','arrived'].includes(ride.state)||Date.parse(ride.expiresAt)<=now()&&ride.state==='requested')stop(409,'fare_not_available');const f=await read('ride_fares_v1',ride.$id);if(!f)stop(409,'fare_required');await create('ride_cash_confirmations_v1',hash(ride.$id+':fare_accept'),{rideId:ride.$id,actorId:id,kind:'fare_accept',recordedAt:new Date(now()).toISOString()});
  }else if(input.op==='commerce.cash'){
    if(ride.state!=='completed')stop(409,'journey_not_completed');const v=await fareView(ride);if(!v.fareAccepted)stop(409,'agreed_fare_required');await create('ride_cash_confirmations_v1',hash(ride.$id+':'+p.role),{rideId:ride.$id,actorId:id,kind:p.role,recordedAt:new Date(now()).toISOString()});
  }
  return reply(200,{ok:true,...await fareView(ride)});
 }catch(e){return fail(e?.status||503,e?.error||'commerce_service_unavailable');}
}
