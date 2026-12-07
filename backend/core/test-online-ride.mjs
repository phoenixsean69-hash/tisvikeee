import assert from 'node:assert/strict';
import {handleOnlineRide,handleWaysLink} from './ways-link.js';
import {handleSmsTrips} from './sms-trips.js';
const B='/tablesdb/tisvike/tables/',T='ways_pickup_links',E='sms_driver_trip_events_v1',O='online_pickups';
const db=new Map(),clock=1796500000000,now=()=>clock;let checks=0,failSignal=false;
const add=(t,k,d,permissions=[])=>db.set(t+'/'+k,{$id:k,$permissions:permissions,...d});
for(const [id,role,phone] of [['passenger','user','+263771234567'],['driver','driver','+263780790119'],['otherdriver','driver','+263771111111'],['mary','trusted_user','+263772222222'],['outsider','user','+263773333333']])add('profiles',id,{role,phone,accountStatus:'active',fullName:id});
add('drivers','driver-reg',{accountId:'driver',archived:false,vehicle:'Honda Fit',plate:'ABC1234'});
add('driver_identity','driver-reg',{reviewedBy:'verifier',reviewedAt:new Date(clock-10000).toISOString(),licenceExpiresAt:new Date(clock+86400000).toISOString()});
add('trusted_relationships','rel',{userId:'passenger',trustedUserId:'mary',status:'active'});
const ret=(status,body)=>({status,body});
async function request(path,server,method='GET',data){const u=new URL('https://local.invalid'+path),p=u.pathname.slice(B.length);if([T,E,O,'online_pickup_decisions','private_ride_availability','ride_signals','ways_signals','ways_latest_locations'].includes(p))return ret(200,{enabled:true,rowSecurity:true,$permissions:[]});if(p===E+'/indexes/driver_events')return ret(200,{status:'available',type:'key',columns:['driverAccountId']});const [t,k]=p.split('/rows');if(k===''){
 if(method==='POST'){if(db.has(t+'/'+data.rowId))return ret(409,{});assert.deepEqual(data.permissions,[]);add(t,data.rowId,data.data);return ret(201,db.get(t+'/'+data.rowId));}
 const qs=u.searchParams.getAll('queries[]').map(JSON.parse);return ret(200,{rows:[...db].filter(([key,row])=>key.startsWith(t+'/')&&qs.filter(x=>x.method==='equal').every(x=>x.values.includes(row[x.attribute]))).map(x=>x[1])});
 }const id=k?.slice(1);if(method==='DELETE'){db.delete(t+'/'+id);return ret(204,{});}if(method==='PUT'){if(failSignal&&t==='ride_signals')return ret(503,{});add(t,id,data.data,data.permissions);return ret(200,db.get(t+'/'+id));}const r=db.get(t+'/'+id);return r?ret(200,r):ret(404,{type:'row_not_found'});}
async function run(id,input){let out;const f=input.op.startsWith('onlineRide.')?handleOnlineRide:input.op.startsWith('smsTrip.')?handleSmsTrips:handleWaysLink;await f({input,id,server:{},request,now,reply:(http,body)=>{out={http,...body}},fail:(http,error)=>{out={http,error}}});return out;}
const rid=n=>n.toString(16).padStart(32,'0');const payload=(id,extra={})=>({op:'onlineRide.create',requestId:rid(id),driverPhone:'0780790119',destination:'Chipadze',pickup:'-17.31,31.33',drop:'-17.32,31.34',...extra});
const create=(n,extra)=>run('passenger',payload(n,extra));const status=(n,who='passenger')=>run(who,{op:'onlineRide.status',requestId:rid(n)});const accept=(n,who='driver')=>run(who,{op:'smsTrip.accept',requestId:rid(n),destination:'Chipadze'});const list=who=>run(who,{op:'onlineRide.list'});const decline=n=>run('driver',{op:'onlineRide.decline',requestId:rid(n)});const check=async(name,f)=>{await f();checks++;console.log('PASS '+name);};
await check('verified private availability independent of establishment',async()=>{const r=await run('driver',{op:'onlineRide.availability.get'});assert.equal(r.eligible,true);assert.equal(r.available,true);});
await check('unverified driver not eligible',async()=>assert.equal((await run('otherdriver',{op:'onlineRide.availability.get'})).available,false));
await check('off duty denies new internet ride',async()=>{await run('driver',{op:'onlineRide.availability.set',available:false});assert.equal((await create(1)).reason,'driver_off_duty');assert(!db.has(T+'/'+rid(1)));await run('driver',{op:'onlineRide.availability.set',available:true});});
await check('unknown driver permits SMS fallback',async()=>assert.equal((await create(1,{driverPhone:'0779999999'})).reason,'driver_not_registered'));
await check('unverified driver not offered as live booking',async()=>assert.equal((await create(1,{driverPhone:'0771111111'})).reason,'driver_verification_required'));
await check('invalid coordinates blocked',async()=>assert.equal((await create(1,{pickup:'-91,31'})).http,400));
await check('nonpassenger cannot send online ride',async()=>assert.equal((await run('mary',payload(1))).http,403));
await check('internet request creates one private link and assigned signal',async()=>{const r=await create(1);assert.equal(r.delivered,true);assert.equal(r.status,'pending');assert.equal(db.get(T+'/'+rid(1)).driverId,'driver');assert.deepEqual(db.get(O+'/'+rid(1)).$permissions,[]);assert.deepEqual(db.get('ride_signals/driver').$permissions,['read("user:driver")']);});
await check('same request replay does not duplicate',async()=>{assert.equal((await create(1)).delivered,true);assert.equal([...db.keys()].filter(k=>k.startsWith(O+'/')).length,1);});
await check('conflicting request replay rejected',async()=>assert.equal((await create(1,{pickup:'-17,31'})).http,409));
await check('assigned driver sees pickup, other driver sees nothing',async()=>{assert.equal((await list('driver')).requests[0].pickup,'-17.31,31.33');assert.equal((await list('otherdriver')).requests.length,0);});
await check('unrelated passenger status access denied',async()=>assert.equal((await status(1,'outsider')).http,403));
await check('no Ways before acceptance',async()=>assert.equal((await run('mary',{op:'ways.monitor.list'})).journeys.length,0));
await check('wrong driver denied',async()=>assert.equal((await accept(1,'otherdriver')).http,403));
await check('accept sends passenger and trusted signals',async()=>{assert.equal((await accept(1)).http,200);assert.equal((await status(1)).status,'accepted');assert.deepEqual(db.get('ride_signals/passenger').$permissions,['read("user:passenger")']);assert.deepEqual(db.get('ride_signals/mary').$permissions,['read("user:mary")']);assert.equal((await run('mary',{op:'ways.monitor.list'})).journeys.length,1);});
await check('duplicate SMS acceptance is idempotent',async()=>assert.equal((await accept(1)).http,200));
await check('accepted request cannot decline',async()=>assert.equal((await decline(1)).http,409));
await check('completion ends tracking and passenger sees completion',async()=>{assert.equal((await run('driver',{op:'smsTrip.complete',requestId:rid(1),cashCents:-1})).http,200);assert.equal((await status(1)).status,'completed');assert.equal((await run('mary',{op:'ways.monitor.list'})).journeys.length,0);});
await check('decline blocks later SMS duplicate acceptance',async()=>{await create(2);assert.equal((await decline(2)).handled,true);assert.equal((await status(2)).status,'declined');assert.equal((await accept(2)).http,409);});
await check('legacy SMS decline still falls back to native inbox',async()=>assert.equal((await decline(9)).handled,false));
await check('missed notification does not duplicate or lose durable request',async()=>{failSignal=true;assert.equal((await create(3)).delivered,true);assert((await list('driver')).requests.some(r=>r.id===rid(3)));failSignal=false;});
await check('cancellation ends access',async()=>{await accept(3);await run('driver',{op:'smsTrip.cancel',requestId:rid(3)});assert.equal((await status(3)).status,'cancelled');assert.equal((await run('mary',{op:'ways.monitor.list'})).journeys.length,0);});
await check('concurrent accept and decline cannot both succeed',async()=>{await create(4);const results=await Promise.all([accept(4),decline(4)]);assert.equal(results.filter(r=>r.http===200).length,1);});
console.log(`PASS ${checks} online ride fixture assertions (no cloud calls)`);
