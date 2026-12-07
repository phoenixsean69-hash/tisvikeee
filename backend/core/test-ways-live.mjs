import assert from 'node:assert/strict';
import {handleWaysLink} from './ways-link.js';
import {handleSmsTrips} from './sms-trips.js';
const T='ways_pickup_links', E='sms_driver_trip_events_v1', B='/tablesdb/tisvike/tables/';
const db=new Map(),now0=1796500000000;let clock=now0,seq=0,publicTable=false,checks=0;
const now=()=>clock, newId=()=> (++seq).toString(16).padStart(32,'0');
const add=(t,k,d)=>db.set(t+'/'+k,{$id:k,$permissions:[],...d});
for(const [id,role,phone] of [['passenger','user','+263771234567'],['driver','driver','+263780790119'],['otherdriver','driver','+263771111111'],['mary','trusted_user','+263772222222'],['outsider','trusted_user','+263773333333']])add('profiles',id,{role,phone,accountStatus:'active',fullName:id});
add('trusted_relationships','rel',{userId:'passenger',trustedUserId:'mary',status:'active'});
const ret=(status,body)=>({status,body});
async function request(path,server,method='GET',data){const u=new URL('https://local.invalid'+path);const p=u.pathname.slice(B.length);if(p===T||p===E||p==='ways_latest_locations'||p==='ways_signals')return ret(200,{enabled:true,rowSecurity:true,$permissions:publicTable&&p===T?['read("any")']:[]});if(p===E+'/indexes/driver_events')return ret(200,{status:'available',type:'key',columns:['driverAccountId']});const [t,k]=p.split('/rows');if(k===''){
 if(method==='POST'){if(db.has(t+'/'+data.rowId))return ret(409,{});assert.deepEqual(data.permissions,[]);add(t,data.rowId,data.data);return ret(201,db.get(t+'/'+data.rowId));}
 const qs=u.searchParams.getAll('queries[]').map(JSON.parse);return ret(200,{rows:[...db].filter(([key,row])=>key.startsWith(t+'/')&&qs.filter(x=>x.method==='equal').every(x=>x.values.includes(row[x.attribute]))).map(x=>x[1])});
 }if(method==='DELETE'){db.delete(t+'/'+k.slice(1));return ret(204,{});}if(method==='PUT'){const id=k.slice(1);db.set(t+'/'+id,{$id:id,$permissions:data.permissions,...data.data});return ret(200,db.get(t+'/'+id));}const r=db.get(t+'/'+k?.slice(1));return r?ret(200,r):ret(404,{type:'row_not_found'});}
async function run(id,input){let out;await (input.op.startsWith('smsTrip.')?handleSmsTrips:handleWaysLink)({input,id,server:{},request,now,newId,reply:(status,body)=>{out={status,...body}},fail:(status,error)=>{out={status,error}}});return out;}
const create=(id='passenger',driverPhone='0780790119')=>run(id,{op:'ways.request.create',driverPhone,destination:'Chipadze'});
const list=(id='mary')=>run(id,{op:'ways.journeys.list'});const active=()=>run('driver',{op:'ways.driver.active'});
const accept=(id,req,destination='Chipadze')=>run(id,{op:'smsTrip.accept',requestId:req,destination});
const check=async(name,fn)=>{await fn();checks++;console.log('PASS '+name);};let rid;
await check('only passenger creates link',async()=>assert.equal((await create('mary')).status,403));
await check('unknown phone preserves unlinked fallback',async()=>assert.equal((await create('passenger','0779999999')).linked,false));
await check('duplicate phone refuses ambiguous assignment',async()=>{add('profiles','duplicate',{role:'driver',accountStatus:'active',phone:'+263780790119'});assert.equal((await create()).linked,false);db.delete('profiles/duplicate');});
await check('private link created with server token',async()=>{let r=await create();assert.equal(r.linked,true);rid=r.requestId;assert.equal(db.get(T+'/'+rid).driverId,'driver');assert.deepEqual(db.get(T+'/'+rid).$permissions,[]);});
await check('no access before acceptance',async()=>{assert.equal((await list()).journeys.length,0);assert.equal((await active()).journeys.length,0);});
await check('wrong driver cannot accept linked request',async()=>assert.equal((await accept('otherdriver',rid)).status,403));
await check('modified destination cannot accept',async()=>assert.equal((await accept('driver',rid,'Other place')).status,403));
await check('acceptance starts eligibility',async()=>{assert.equal((await accept('driver',rid)).status,200);assert.equal((await list()).journeys[0].requestId,rid);assert.equal((await active()).journeys.length,1);});
await check('unrelated account and passenger denied',async()=>{assert.equal((await list('outsider')).journeys.length,0);assert.equal((await list('passenger')).status,403);});
await check('revocation removes access immediately',async()=>{db.get('trusted_relationships/rel').status='revoked';assert.equal((await list()).journeys.length,0);db.get('trusted_relationships/rel').status='active';});
await check('suspended driver removes access',async()=>{db.get('profiles/driver').accountStatus='suspended';assert.equal((await list()).journeys.length,0);db.get('profiles/driver').accountStatus='active';});
await check('complete stops eligibility',async()=>{assert.equal((await run('driver',{op:'smsTrip.complete',requestId:rid,cashCents:100})).status,200);assert.equal((await list()).journeys.length,0);assert.equal((await active()).journeys.length,0);});
await check('cancel stops eligibility',async()=>{let r=(await create()).requestId;await accept('driver',r);assert.equal((await list()).journeys.length,1);await run('driver',{op:'smsTrip.cancel',requestId:r});assert.equal((await list()).journeys.length,0);});
await check('expired unaccepted request fails closed',async()=>{let r=(await create()).requestId;clock+=21600001;assert.equal((await accept('driver',r)).status,409);clock=now0;});
await check('abandoned accepted ride expires after 24 hours',async()=>{let r=(await create()).requestId;await accept('driver',r);clock+=86400000;assert.equal((await list()).journeys.length,0);clock=now0;});
await check('private SMS fallback remains compatible',async()=>assert.equal((await accept('otherdriver','f'.repeat(32))).status,200));
await check('public link table denied',async()=>{publicTable=true;assert.equal((await list()).status,503);assert.equal((await create()).status,503);publicTable=false;});
console.log(`PASS ${checks} W02 fixture tests (no live cloud operations)`);

const monitor=(id='mary')=>run(id,{op:'ways.monitor.list'});
for(const j of (await active()).journeys)await run('driver',{op:'smsTrip.cancel',requestId:j.requestId});
let live=(await create()).requestId;
const publish=(id='driver',extra={})=>run(id,{op:'ways.location.publish',requestId:live,lat:-17.3,lon:31.3,accuracy:12,observedAt:new Date(clock).toISOString(),...extra});
await check('no GPS before acceptance',async()=>assert.equal((await publish()).status,403));
await accept('driver',live);
await check('acceptance emits private signal',async()=>assert.deepEqual(db.get('ways_signals/mary').$permissions,['read("user:mary")']));
await check('wrong driver cannot publish',async()=>assert.equal((await publish('otherdriver')).status,403));
await check('bad coordinates rejected',async()=>assert.equal((await publish('driver',{lat:999})).status,400));
await check('fresh fix stored privately',async()=>{assert.equal((await publish()).stored,true);assert.deepEqual(db.get('ways_latest_locations/'+live).$permissions,[]);});
await check('multiple accepted linked rides cannot publish GPS',async()=>{let other=(await create()).requestId;await accept('driver',other);assert.equal((await publish()).status,409);await run('driver',{op:'smsTrip.cancel',requestId:other});});
await check('rapid updates coalesced',async()=>assert.equal((await publish()).stored,false));
await check('trusted viewer receives actual fix',async()=>assert.equal((await monitor()).journeys.find(j=>j.requestId===live).location.lat,-17.3));
await check('unrelated viewer cannot see fix',async()=>assert.equal((await monitor('outsider')).journeys.length,0));
await check('revocation removes fix access',async()=>{db.get('trusted_relationships/rel').status='revoked';assert.equal((await monitor()).journeys.length,0);db.get('trusted_relationships/rel').status='active';});
await check('completion denies later GPS and hides map',async()=>{await run('driver',{op:'smsTrip.complete',requestId:live,cashCents:0});assert.equal((await publish()).status,403);assert(!((await monitor()).journeys.some(j=>j.requestId===live)));assert(!db.has('ways_latest_locations/'+live));});
console.log('PASS '+checks+' lifecycle and location fixture assertions');
