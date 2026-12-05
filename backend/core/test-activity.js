// M11B: development-only, read-only driver activity. Never dispatches or pays.
const ACCOUNT='6b13b90900002349f633';
const DRIVER='r7-0175b9ca0a1eb26adf49e5a0d62844af';
const BASE='/tablesdb/tisvike/tables/';
const privateAcl=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
export async function handleTestActivity({input,id,server,request,reply,fail}){
 if(input?.op!=='activity.test.get'||Object.keys(input).length!==1)return fail(400,'invalid_request');
 if(id!==ACCOUNT)return fail(403,'access_denied');
 const get=async p=>{const r=await request(p,server);if(r.status!==200)throw Error('activity_store_unavailable');return r.body;};
 try{
  const profile=await get(BASE+'profiles/rows/'+id);
  const driver=await get(BASE+'drivers/rows/'+DRIVER);
  if(profile.$id!==id||profile.role!=='driver'||profile.accountStatus!=='active'||driver.$id!==DRIVER||driver.accountId!==id||driver.archived===true)return fail(403,'access_denied');
  async function list(table,isTrip){
   const meta=await get(BASE+table);
   if(meta.$id!==table||meta.rowSecurity!==true||meta.enabled!==true||!privateAcl(meta))throw Error('activity_permissions_not_ready');
   const query=encodeURIComponent(JSON.stringify({method:'limit',values:[100]}));
   const rows=await get(BASE+table+'/rows?queries[]='+query);
   if(!Array.isArray(rows.rows)||rows.total!==rows.rows.length||rows.rows.length>100)throw Error('activity_list_incomplete');
   return rows.rows.map(r=>{
    if(!privateAcl(r)||r.accountId!==id||r.driverId!==DRIVER||r.source!=='development_seed'||r.currency!=='USD'||r.status!==(isTrip?'sample_completed':'sample_pending')||(isTrip&&r.paymentStatus!=='sample_paid')||!Number.isSafeInteger(r.fareCents)||r.fareCents<0||r.fareCents>100000||!Number.isSafeInteger(r.distanceMetres)||r.distanceMetres<0||typeof r.pickupName!=='string'||typeof r.destination!=='string'||typeof r.$id!=='string'||!Number.isFinite(Date.parse(r.occurredAt)))throw Error('invalid_activity_record');
    return {id:r.$id,pickupName:r.pickupName,destination:r.destination,occurredAt:r.occurredAt,distanceMetres:r.distanceMetres,fareCents:r.fareCents,status:r.status};
   }).sort((a,b)=>Date.parse(b.occurredAt)-Date.parse(a.occurredAt));
  }
  const [trips,requests]=await Promise.all([list('driver_test_trips',true),list('driver_test_ride_requests',false)]);
  return reply(200,{ok:true,developmentOnly:true,accountId:id,trips,requests,grossCents:trips.reduce((s,r)=>s+r.fareCents,0)});
 }catch(e){return fail(503,['activity_permissions_not_ready','activity_list_incomplete','invalid_activity_record'].includes(e.message)?e.message:'activity_store_unavailable');}
}
