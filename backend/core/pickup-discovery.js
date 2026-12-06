// U02A: read-only passenger pickup discovery. No booking, dispatch or writes.
const BASE='/tablesdb/tisvike/tables/';
const idOk=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(x);
const town=x=>typeof x==='string'?x.trim().toLowerCase().replace(/\s+/g,'-'):'';
const text=(x,n=128)=>typeof x==='string'?x.trim().slice(0,n):'';
const privateAcl=x=>Array.isArray(x?.$permissions)&&x.$permissions.length===0;
const TEST_ACCOUNT='6b13b90900002349f633';
const TEST_DRIVER='r7-0175b9ca0a1eb26adf49e5a0d62844af';
const testRef=x=>typeof x==='string'&&/^(?:TST|TEST|DEMO|MOCK|SAMPLE)[-_ ]/i.test(x);
export async function handlePickupDiscovery({input,id,server,request,reply,fail,now=Date.now}){
 if(input?.op!=='ride.pickups'||Object.keys(input).length!==1)return fail(400,'invalid_request');
 if(!idOk(id))return fail(403,'access_denied');
 const read=async(t,k)=>{const r=await request(BASE+t+'/rows/'+encodeURIComponent(k),server);if(r.status===404&&r.body?.type==='row_not_found')return null;if(r.status!==200||r.body?.$id!==k)throw Error('pickup_store_unavailable');return r.body;};
 const q=(method,attribute,values)=>'queries[]='+encodeURIComponent(JSON.stringify({method,...(attribute?{attribute}:{}),values}));
 async function list(t){let cursor,all=[],seen=new Set();for(let page=0;page<10;page++){const r=await request(BASE+t+'/rows?'+[q('limit',null,[100]),q('orderAsc','$id',[]),...(cursor?[q('cursorAfter',null,[cursor])]:[])].join('&'),server);if(r.status!==200||!Array.isArray(r.body?.rows)||r.body.rows.length>100)throw Error('pickup_store_unavailable');for(const x of r.body.rows){if(!idOk(x.$id)||seen.has(x.$id))throw Error('pickup_store_unavailable');seen.add(x.$id);all.push(x);}if(r.body.rows.length<100)return all;cursor=r.body.rows.at(-1).$id;}throw Error('pickup_scan_limit');}
 try{
  const p=await read('profiles',id);if(p?.role!=='user'||p.accountStatus!=='active')return fail(403,'access_denied');
  const region=town(p.region);if(!region)return reply(200,{ok:true,accountId:id,region:'',points:[],asOf:new Date(now()).toISOString()});
  const meta=await request(BASE+'driver_availability',server);if(meta.status!==200||meta.body?.$id!=='driver_availability'||meta.body.enabled!==true||meta.body.rowSecurity!==true||!privateAcl(meta.body))throw Error('pickup_permissions_not_ready');
  const [points,availability]=await Promise.all([list('pickup_points'),list('driver_availability')]);
  const pointMap=new Map(points.filter(x=>x.active===true&&x.archived!==true&&town(x.region)===region&&text(x.name)&&Number.isFinite(x.latitude)&&Math.abs(x.latitude)<=90&&Number.isFinite(x.longitude)&&Math.abs(x.longitude)<=180).map(x=>[x.$id,{id:x.$id,name:text(x.name),region:text(x.region),drivers:[]}]));
  const candidates=availability.filter(a=>a.$id!==TEST_ACCOUNT&&a.driverId!==TEST_DRIVER&&a.approved===true&&privateAcl(a)&&idOk(a.driverId)&&pointMap.has(a.pickupPointId)&&Date.parse(a.expiresAt)>now());
  if(candidates.length>60)throw Error('pickup_scan_limit');
  const duplicateIds=new Set(candidates.filter((a,i)=>candidates.findIndex(b=>b.driverId===a.driverId)!==i).map(a=>a.driverId));
  async function candidate(a){
   if(duplicateIds.has(a.driverId))return;
   const [owner,d,e]=await Promise.all([read('profiles',a.$id),read('drivers',a.driverId),read('driver_identity',a.driverId)]);
   if(owner?.role!=='driver'||owner.accountStatus!=='active'||town(owner.region)!==region||d?.accountId!==a.$id||d.archived===true||town(d.region)!==region||d.pickupPointId!==a.pickupPointId||!e?.reviewedBy||!Number.isFinite(Date.parse(e.reviewedAt))||!(Date.parse(e.licenceExpiresAt)>now())||!(Date.parse(a.expiresAt)>now())||testRef(d.plate)||testRef(e.nationalIdNumber)||testRef(e.licenceNumber)||!text(d.displayName)||!text(d.vehicle)||!text(d.plate))return;
   pointMap.get(a.pickupPointId).drivers.push({id:d.$id,name:text(d.displayName),vehicle:text(d.vehicle),plate:text(d.plate,32),color:text(d.vehicleColor,64),expiresAt:a.expiresAt});
  }
  for(let i=0;i<candidates.length;i+=5)await Promise.all(candidates.slice(i,i+5).map(candidate));
  const stamp=now();const result=[...pointMap.values()].map(p=>({...p,drivers:p.drivers.filter(d=>Date.parse(d.expiresAt)>stamp).sort((a,b)=>a.name.localeCompare(b.name))})).sort((a,b)=>a.name.localeCompare(b.name));
  return reply(200,{ok:true,accountId:id,region:text(p.region),points:result,asOf:new Date(stamp).toISOString()});
 }catch(e){return fail(503,['pickup_permissions_not_ready','pickup_scan_limit'].includes(e.message)?e.message:'pickup_store_unavailable');}
}
