// M12: read-only own-account vehicle details. No evidence files or authorization changes.
const BASE='/tablesdb/tisvike/tables/';
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(x);
const text=x=>typeof x==='string'?x.slice(0,180):'';
export async function handleDriverVehicle({input,id,server,request,reply,fail}){
 if(input?.op!=='vehicle.get'||Object.keys(input).length!==1)return fail(400,'invalid_request');
 if(!validId(id))return fail(403,'access_denied');
 const get=async p=>{const r=await request(BASE+p,server);if(r.status===404&&r.body?.type==='row_not_found')return null;if(r.status!==200)throw Error('vehicle_store_unavailable');return r.body;};
 const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
 try{
  const p=await get('profiles/rows/'+id);
  if(p?.$id!==id||p.role!=='driver'||p.accountStatus!=='active')return fail(403,'access_denied');
  let found=[],cursor,finished=false;
  // Existing drivers table need not have an accountId index; paginate bounded server-only scan.
  for(let n=0;n<50;n++){
   const r=await get('drivers/rows?'+[q('limit',null,[100]),q('orderAsc','$id',[]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'));
   if(!Array.isArray(r?.rows)||r.rows.length>100)throw Error('vehicle_store_unavailable');
   found.push(...r.rows.filter(x=>x.accountId===id));
   if(r.rows.length<100){finished=true;break;}
   const next=r.rows.at(-1)?.$id;if(!validId(next)||next===cursor)throw Error('vehicle_store_unavailable');cursor=next;
  }
  if(!finished||found.length>1)throw Error('vehicle_store_unavailable');
  if(!found.length)return reply(200,{ok:true,accountId:id,vehicle:null});
  const d=found[0];if(!validId(d.$id)||d.archived===true)return fail(403,'access_denied');
  const evidence=await get('driver_identity/rows/'+encodeURIComponent(d.$id));
  if(evidence?.$id!==d.$id||!evidence.reviewedBy||!evidence.reviewedAt||!Number.isFinite(Date.parse(evidence.licenceExpiresAt)))throw Error('vehicle_store_unavailable');
  const point=validId(d.pickupPointId)?await get('pickup_points/rows/'+encodeURIComponent(d.pickupPointId)):null;
  if(point&&point.$id!==d.pickupPointId)throw Error('vehicle_store_unavailable');
  if(!text(d.vehicle)||!text(d.plate))throw Error('vehicle_store_unavailable');
  return reply(200,{ok:true,accountId:id,vehicle:{id:d.$id,model:text(d.vehicle),plate:text(d.plate),color:text(d.vehicleColor),vehicleClass:text(d.vehicleClass),region:text(d.region),pickupName:point?text(point.name):'',pickupActive:point?.active===true&&point.archived!==true,licenceClass:text(evidence.licenceClass),licenceExpiresAt:evidence.licenceExpiresAt}});
 }catch(_){return fail(503,'vehicle_store_unavailable');}
}
