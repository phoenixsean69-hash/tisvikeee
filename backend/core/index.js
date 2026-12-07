// Appwrite Function: authenticated, create-once mobile profile. No verifier permissions.
export function createHandler({fetcher=fetch,env=process.env}={}) {
 return async ({req,res})=>{
  const reply=(status,body)=>res.json(body,status,{'cache-control':'no-store'});
  const fail=(status,error)=>reply(status,{ok:false,error});
  try {
   if(req.method!=='POST')return fail(405,'method_not_allowed');
   const jwt=req.headers['x-appwrite-user-jwt'],key=req.headers['x-appwrite-key'];
   if(!jwt)return fail(401,'sign_in_required');
   const endpoint=env.APPWRITE_FUNCTION_API_ENDPOINT?.replace(/\/$/,'');
   if(!endpoint||env.APPWRITE_FUNCTION_PROJECT_ID!=='tisvike'||!key)return fail(503,'service_unavailable');
   const common={'X-Appwrite-Project':'tisvike','Content-Type':'application/json'};
   const request=async(path,auth,method='GET',data)=>{
    const r=await fetcher(endpoint+path,{method,headers:{...common,...auth},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(7000)});
    let body;try{body=await r.json();}catch(_){body={};}return {status:r.status,body};
   };
   const u=await request('/account',{'X-Appwrite-JWT':jwt});
   if(u.status!==200||u.body.status!==true||typeof u.body.$id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(u.body.$id))return fail(401,'sign_in_required');
   const id=u.body.$id,server={'X-Appwrite-Key':key};
   let input;try{const raw=req.bodyText;if(typeof raw!=='string'||raw.length>6*1024*1024)return fail(400,'invalid_request');input=JSON.parse(raw);}catch(_){return fail(400,'invalid_request');}
   // TISVIKE_SAFE_RIDE_RELEASE_V1


   // TISVIKE_COMBINED_RELEASE_V2

   // TISVIKE_TRUSTED_USER_V1
   if(typeof input?.op==='string'&&input.op.startsWith('trusted.')){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleTrusted}=await import('./trusted-users.js');return await handleTrusted({input,id,server,request,reply,fail});}
   if(['onlineRide.create','smsTrip.accept'].includes(input?.op)&&typeof input.requestId==='string'){const {isScheduledReference}=await import('./scheduled-rides.js');if(await isScheduledReference({request,server,requestId:input.requestId}))return fail(409,'use_scheduled_ride_operation');}
   if(typeof input?.op==='string'&&input.op.startsWith('scheduledRide.')){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleScheduledRide}=await import('./scheduled-rides.js');return await handleScheduledRide({input,id,server,request,reply,fail});}
   if(typeof input?.op==='string'&&input.op.startsWith('onlineRide.')){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleOnlineRide}=await import('./ways-link.js');return await handleOnlineRide({input,id,server,request,reply,fail});}
   if(typeof input?.op==='string'&&input.op.startsWith('report.')){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleJourneyReports}=await import('./journey-report.js');return await handleJourneyReports({input,id,server,request,reply,fail});}
   // W02: authenticated link and tracking eligibility, no GPS data yet.
   if(['ways.request.create','ways.journeys.list','ways.driver.active','ways.location.publish','ways.monitor.list'].includes(input?.op)){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleWaysLink}=await import('./ways-link.js');const {recordReportFix}=await import('./journey-report.js');return await handleWaysLink({input,id,server,request,reply,fail,recordReportFix});}
   // TISVIKE_SMS_FIRST_V1 - only the authenticated driver records SMS pickups.
   if(['smsTrip.list','smsTrip.accept','smsTrip.complete','smsTrip.cancel'].includes(input?.op)){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleSmsTrips}=await import('./sms-trips.js');const {archiveCompletedTrip}=await import('./journey-report.js');return await handleSmsTrips({input,id,server,request,reply,fail,archiveCompletedTrip});}
   // M12: authenticated own-vehicle details.
   if(input?.op==='vehicle.get'){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleDriverVehicle}=await import('./driver-vehicle.js');return await handleDriverVehicle({input,id,server,request,reply,fail});}
   // M11B_ACTIVITY: read-only development activity.
   if(input?.op==='activity.test.get'){if(req.bodyText.length>2048)return fail(400,'invalid_request');const {handleTestActivity}=await import('./test-activity.js');return await handleTestActivity({input,id,server,request,reply,fail});}
   // M08 availability operations
   if(input&&typeof input==='object'&&!Array.isArray(input)&&['availability.get','availability.on','availability.off','availability.summary'].includes(input.op)){
    if(req.bodyText.length>2048)return fail(400,'invalid_request');
    const {handleAvailability}=await import('./availability.js');return await handleAvailability({input,id,server,request,reply,fail});
   }
   // M07 regional operations, separate from existing profile authentication.
   if(input&&typeof input==='object'&&!Array.isArray(input)&&['registration.send','registration.status','registration.review','registration.pickupPoints'].includes(input.op)){
    const {handleRegional}=await import('./regional-registration.js');return await handleRegional({input,id,server,endpoint,request,fetcher,reply,fail});
   }
   if(req.bodyText.length>2048||!input||typeof input!=='object'||Array.isArray(input)||!['get','enroll'].includes(input.op))return fail(400,'invalid_request');
   const allowed=input.op==='get'?['op']:['op','role','phone','region'];
   if(Object.keys(input).some(k=>!allowed.includes(k)))return fail(400,'invalid_request');
   const path='/tablesdb/tisvike/tables/profiles/rows',rowPath=path+'/'+encodeURIComponent(id);
   const read=()=>request(rowPath,server);
   const publicProfile=(p)=>{
    if(p.$id!==id||!['user','driver','trusted_user'].includes(p.role)||!['active','suspended'].includes(p.accountStatus))return fail(503,'invalid_profile');
    return reply(200,{ok:true,profile:{id,role:p.role,accountStatus:p.accountStatus}});
   };
   const old=await read();
   if(old.status===200){if(input.op==='enroll'&&old.body.role!==input.role)return fail(409,'role_already_selected');return publicProfile(old.body);}
   if(old.status!==404||old.body.type!=='row_not_found')return fail(503,'profile_store_unavailable');
   if(input.op==='get')return reply(200,{ok:true,profile:null});
   const role=input.role,phone=typeof input.phone==='string'?input.phone.trim().replace(/[ ()-]/g,''):'',region=typeof input.region==='string'?input.region.trim():'';
   const fullName=typeof u.body.name==='string'?u.body.name.trim():'';
   if(!['user','driver','trusted_user'].includes(role)||!/^\+263[0-9]{9}$/.test(phone)||region.length>100||(role==='driver'&&region.length<2)||fullName.length<2||fullName.length>128)return fail(400,'invalid_profile_details');
   const created=await request(path,server,'POST',{rowId:id,data:{role,phone,region,fullName,accountStatus:'active'},permissions:[]});
   if(created.status===201||created.status===200)return publicProfile(created.body);
   if(created.status===409){const winner=await read();if(winner.status===200){if(winner.body.role!==role)return fail(409,'role_already_selected');return publicProfile(winner.body);}}
   return fail(503,'profile_store_unavailable');
  }catch(_){return fail(503,'service_unavailable');}
 };
}
export default createHandler();
