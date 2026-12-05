// M08: server-authorized, short-lived pickup availability. No ride dispatch.
const BASE='/tablesdb/tisvike/tables/';
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(x);
const town=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,'-');
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const coordinate=(lat,lon)=>finite(lat)&&finite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===keys.sort().join(',');
const LIVE_MS=5*60*1000;
export function distanceMeters(a,b,c,d){const r=Math.PI/180;const h=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));}
export async function handleAvailability({input,id,server,request,reply,fail,now=Date.now}){
 const stop=(status,error)=>{throw {status,error};};
 const call=(p,m='GET',data)=>request(p,server,m,data);
 const row=(t,k)=>BASE+t+'/rows/'+encodeURIComponent(k);
 const read=async(t,k)=>{const r=await call(row(t,k));if(r.status===404&&r.body.type==='row_not_found')return null;if(r.status!==200)stop(503,'availability_store_unavailable');return r.body;};
 const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
 async function list(path,field){let out=[],cursor;for(let n=0;n<50;n++){let r=await call(path+'?'+[q('limit',null,[100]),q('orderAsc','$id',[]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'));if(r.status!==200||!Array.isArray(r.body[field]))stop(503,'availability_store_unavailable');const page=r.body[field];out.push(...page);if(page.length<100)return out;cursor=page.at(-1).$id;if(!validId(cursor))stop(503,'availability_store_unavailable');}stop(503,'availability_scan_limit');}
 const checkExpiry=x=>Number.isFinite(Date.parse(x))&&Date.parse(x)>now();
 async function eligible(a){
  if(!a||a.approved!==true||!validId(a.driverId)||!validId(a.$id)||!Array.isArray(a.$permissions)||a.$permissions.length!==0)return {reason:'approval_required'};
  const [profile,driver,evidence]=await Promise.all([read('profiles',a.$id),read('drivers',a.driverId),read('driver_identity',a.driverId)]);
  if(profile?.role!=='driver'||profile.accountStatus!=='active'||driver?.accountId!==a.$id||driver.archived===true||!evidence?.reviewedBy||!evidence.reviewedAt||!checkExpiry(evidence.licenceExpiresAt))return {reason:'driver_not_eligible'};
  if(!validId(driver.pickupPointId))return {reason:'pickup_required'};
  const point=await read('pickup_points',driver.pickupPointId);
  if(!point||point.active!==true||point.archived===true||town(point.region)!==town(profile.region)||town(point.region)!==town(driver.region)||!coordinate(point.latitude,point.longitude))return {reason:'pickup_inactive'};
  return {point};
 }
 const view=(a,e)=>({eligible:!!e.point,reason:e.reason||null,available:!!e.point&&a.pickupPointId===e.point.$id&&checkExpiry(a.expiresAt),pickupName:e.point?.name||null,expiresAt:e.point&&a.pickupPointId===e.point.$id&&checkExpiry(a.expiresAt)?a.expiresAt:null});
 try{
  const keys=input.op==='availability.on'?['op','latitude','longitude','accuracy','capturedAt']:input.op==='availability.summary'?['op','pointId']:['op'];
  if(!exact(input,keys))stop(400,'invalid_request');
  const t=await call(BASE+'driver_availability');if(t.status!==200||t.body.rowSecurity!==true||!Array.isArray(t.body.$permissions)||t.body.$permissions.length!==0)stop(503,'availability_permissions_not_ready');
  if(input.op==='availability.summary'){
   if(!validId(input.pointId))stop(400,'invalid_request');
   const point=await read('pickup_points',input.pointId);if(!point)stop(404,'pickup_not_found');
   const region=town(point.region);if(!/^[a-z0-9][a-z0-9-]{0,27}$/.test(region))stop(403,'access_denied');
   const a=await read('verifier_assignments',region+'-primary');
   if(a?.active!==true||a.verifierId!==id||a.townId!==region||a.teamId!=='verifiers-'+region)stop(403,'access_denied');
   for(const team of [a.teamId,'tisvike-verifiers']){const m=await list('/teams/'+team+'/memberships','memberships');if(!m.some(x=>x.userId===id&&x.confirm===true))stop(403,'access_denied');}
   if(point.active!==true||point.archived===true)return reply(200,{ok:true,count:0,active:false,asOf:new Date(now()).toISOString()});
   const all=await list(BASE+'driver_availability/rows','rows');let count=0;
   for(const a of all){if(a.approved!==true||a.pickupPointId!==point.$id||!checkExpiry(a.expiresAt))continue;const e=await eligible(a);if(view(a,e).available&&e.point.$id===point.$id)count++;}
   return reply(200,{ok:true,count,active:true,asOf:new Date(now()).toISOString()});
  }
  if(!['availability.get','availability.on','availability.off'].includes(input.op))stop(400,'invalid_request');
  const a=await read('driver_availability',id);
  if(input.op==='availability.off'){
   if(a){const r=await call(row('driver_availability',id),'PATCH',{data:{expiresAt:null,pickupPointId:null}});if(r.status!==200)stop(503,'availability_write_unconfirmed');}
   return reply(200,{ok:true,available:false});
  }
  const e=await eligible(a);
  if(input.op==='availability.get')return reply(200,{ok:true,...view(a||{},e)});
  if(!e.point)stop(403,e.reason);
  const {latitude,longitude,accuracy,capturedAt}=input;
  if(!coordinate(latitude,longitude)||!finite(accuracy)||accuracy<0||accuracy>100||!finite(capturedAt)||capturedAt>now()+10000||capturedAt<now()-90000)stop(400,'fresh_location_required');
  if(distanceMeters(latitude,longitude,e.point.latitude,e.point.longitude)+accuracy>200)stop(400,'outside_pickup_area');
  const expiresAt=new Date(now()+LIVE_MS).toISOString();
  const r=await call(row('driver_availability',id),'PATCH',{data:{pickupPointId:e.point.$id,expiresAt}});
  if(r.status!==200||r.body.approved!==true||r.body.pickupPointId!==e.point.$id||Date.parse(r.body.expiresAt)!==Date.parse(expiresAt))stop(503,'availability_write_unconfirmed');
  return reply(200,{ok:true,...view(r.body,e)});
 }catch(e){return fail(e?.status||503,e?.error||'availability_service_unavailable');}
}
