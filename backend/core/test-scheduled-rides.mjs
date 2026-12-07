import assert from 'node:assert/strict';
import {handleScheduledRide,bookingSlots,isScheduledReference} from './scheduled-rides.js';
import {handleWaysLink} from './ways-link.js';
import {handleSmsTrips} from './sms-trips.js';
import {recordReportFix,archiveCompletedTrip,handleJourneyReports} from './journey-report.js';
const base='/tablesdb/tisvike/tables/';
const tables=new Map(),transactions=new Map();let serial=0,clock=Date.parse('2026-12-07T12:00:00Z'),breakSignal=false,driverEligible=true,allowLegacyWrites=false;
const t=n=>{if(!tables.has(n))tables.set(n,new Map());return tables.get(n);};
const data=(name,id,fields)=>t(name).set(id,{$id:id,$permissions:[],...fields});
for(const [id,role,phone] of [['passenger','user','+263771000001'],['driver','driver','+263771000002'],['other','user','+263771000003'],['otherDriver','driver','+263771000004'],['trusted','trusted_user','+263771000005']])data('profiles',id,{role,phone,accountStatus:'active'});
const result=(status,body)=>({status,body});
async function request(url,auth,method='GET',d={}){
 if(url==='/tablesdb/transactions'&&method==='POST'){const id='tx'+(++serial);transactions.set(id,[]);return result(201,{$id:id});}
 if(url.startsWith('/tablesdb/transactions/')){
  const id=url.split('/').at(-1),ops=transactions.get(id);if(!ops)return result(404,{});
  if(d.rollback){transactions.delete(id);return result(200,{status:'rolled_back'});}
  // Simulate atomic commit and unique-ID conflicts. No live Appwrite request.
  const clone=new Map([...tables].map(([n,v])=>[n,new Map(v)]));
  for(const {name,key,method,value} of ops){if(!clone.has(name))clone.set(name,new Map());const m=clone.get(name);if(method==='POST'&&m.has(key))return result(409,{});if(['PATCH','DELETE'].includes(method)&&!m.has(key))return result(404,{});if(method==='DELETE'){if(m.get(key)!==value)return result(409,{});m.delete(key);}else m.set(key,value);}
  tables.clear();for(const [k,v] of clone)tables.set(k,v);transactions.delete(id);return result(200,{status:'committed'});
 }
 if(!url.startsWith(base))return result(404,{});
 const [path,qs='']=url.slice(base.length).split('?');const [name,rows,key]=path.split('/');const m=t(name);
 if(rows==='indexes'&&key==='driver_events')return result(200,{status:'available',type:'key',columns:['driverAccountId']});
 if(!rows)return result(200,{$id:name,$permissions:[],enabled:true,rowSecurity:true});
 if(method==='GET'&&key)return m.has(key)?result(200,m.get(key)):result(404,{type:'row_not_found'});
 if(method==='GET'){
  let a=[...m.values()].sort((a,b)=>a.$id.localeCompare(b.$id));for(const s of new URLSearchParams(qs).getAll('queries[]')){const q=JSON.parse(s);if(q.method==='equal')a=a.filter(v=>v[q.attribute]===q.values[0]);if(q.method==='cursorAfter')a=a.filter(v=>v.$id>q.values[0]);if(q.method==='limit')a=a.slice(0,q.values[0]);}return result(200,{rows:a});
 }
 const rid=key||d.rowId;if(method==='POST'&&m.has(rid))return result(409,{});if(['PATCH','DELETE'].includes(method)&&!m.has(rid))return result(404,{});
 if(name==='ride_signals'&&breakSignal)return result(503,{});
 if(!d.transactionId&&allowLegacyWrites&&['ride_signals','ways_signals','ways_latest_locations','ways_report_fixes','ways_reports','ways_report_parts','sms_driver_trip_events_v1'].includes(name)){
  if(method==='DELETE'){m.delete(rid);return result(204,{});}const value={...m.get(rid),...d.data,$id:rid,$permissions:d.permissions??[]};m.set(rid,value);return result(method==='POST'?201:200,value);
 }
 assert(d.transactionId,'Writes must be transactional');const ops=transactions.get(d.transactionId);assert(ops);
 if(method==='DELETE'){ops.push({name,key:rid,method,value:m.get(rid)});return result(204,{});}
 const value={...m.get(rid),...d.data,$id:rid,$permissions:d.permissions??m.get(rid)?.$permissions??[]};ops.push({name,key:rid,method,value});return result(method==='POST'?201:200,value);
}
const run=(id,input)=>handleScheduledRide({input,id,server:{},request,reply:result,fail:(s,error)=>result(s,{error}),now:()=>clock,eligibleDriver:async()=>driverEligible});
const key=n=>n.toString(16).padStart(32,'0');const create=(n,extra={})=>({op:'scheduledRide.create',requestId:key(n),driverPhone:'+263771000002',pickupLabel:'Sonke',pickup:'-17.31,31.33',destination:'Home',drop:'-17.29,31.34',pickupAt:new Date(clock+86400000).toISOString(),identification:'Blue shirt',...extra});
let count=0;function pass(name){count++;console.log('PASS '+name);}
async function status(id,body,expected){const r=await run(id,body);assert.equal(r.status,expected,JSON.stringify(r));return r.body;}
const list=op=>({op:'scheduledRide.list',...op});
const action=(op,ride)=>({op:'scheduledRide.'+op,requestId:ride.requestId,version:ride.updatedAt});
await status('trusted',list(),403);pass('trusted role cannot read booking list');
await status('driver',create(1),403);pass('driver cannot create passenger booking');
await status('passenger',create(1,{pickupAt:new Date(clock-1).toISOString()}),400);pass('past pickup rejected');
await status('passenger',create(1,{pickupAt:new Date(clock+91*86400000).toISOString()}),400);pass('booking horizon enforced');
await status('passenger',create(1,{pickup:'-91,31'}),400);pass('invalid coordinates rejected');
await status('passenger',create(1,{identification:'x'.repeat(201)}),400);pass('identification length validated');
driverEligible=false;await status('passenger',create(1),403);driverEligible=true;pass('unverified driver rejected');
const pending=(await status('passenger',create(1),200)).ride;assert.equal(pending.state,'pending');pass('booking stored pending');
assert.deepEqual(t('scheduled_rides').get(key(1)).$permissions,[]);assert.deepEqual(t('ride_signals').get('driver').$permissions,['read("user:driver")']);assert.deepEqual(Object.keys(t('ride_signals').get('driver')).sort(),['$id','$permissions','revision']);pass('private records and opaque per-user signals');
assert.equal((await status('passenger',create(1),200)).ride.requestId,key(1));assert.equal(t('scheduled_rides').size,1);pass('same ID retry does not duplicate');
await status('passenger',create(1,{destination:'Campus'}),409);pass('conflicting retry denied');
assert.equal((await status('driver',list(),200)).rides.length,1);assert.equal((await status('otherDriver',list(),200)).rides.length,0);assert.equal((await status('other',list(),200)).rides.length,0);pass('participant lists isolated');
await status('otherDriver',action('accept',pending),403);await status('passenger',action('accept',pending),403);pass('only assigned driver accepts');
await status('other',list({cursor:key(1)}),403);pass('foreign pagination cursor denied');
const accepted=(await status('driver',action('accept',pending),200)).ride;assert.equal(accepted.state,'accepted');assert.equal(t('ways_pickup_links').size,0);assert.equal(t('sms_driver_trip_events_v1').size,0);pass('accepting booking does not activate tracking');
await status('driver',action('accept',pending),200);pass('accept retry idempotent');
await status('driver',action('decline',accepted),409);pass('accepted booking cannot be declined');
await status('passenger',action('cancel',pending),409);pass('stale cancellation rejected');
assert.equal((await status('passenger',action('cancel',accepted),200)).ride.state,'cancelled');pass('passenger cancels accepted booking');
const p2=(await status('passenger',create(2),200)).ride;assert.equal((await status('driver',action('decline',p2),200)).ride.state,'declined');await status('driver',action('accept',p2),409);pass('decline final');
const p3=(await status('passenger',create(3),200)).ride;
breakSignal=true;await status('driver',action('accept',p3),503);breakSignal=false;assert.equal(t('scheduled_rides').get(key(3)).state,'pending');pass('signal failure rolls back booking change');
const competing=await Promise.all([run('driver',action('accept',p3)),run('driver',action('decline',p3))]);assert.deepEqual(competing.map(x=>x.status).sort(),[200,409]);pass('simultaneous accept and decline cannot both commit');
const p4=(await status('passenger',create(4),200)).ride;clock+=86400000;await status('driver',action('accept',p4),409);assert.equal((await status('passenger',list(),200)).rides.find(x=>x.requestId===key(4)).state,'expired');pass('missed pending booking expires');
const fetchBooking={op:'scheduledRide.get',requestId:key(1)};
assert.equal((await status('passenger',fetchBooking,200)).peerPhone,'+263771000002');pass('passenger may fetch own booking and assigned driver number');
assert.equal((await status('driver',fetchBooking,200)).peerPhone,'+263771000001');pass('assigned driver may fetch own booking and passenger number');
await status('otherDriver',fetchBooking,403);await status('other',fetchBooking,403);await status('trusted',fetchBooking,403);pass('unrelated roles cannot retrieve booking details');
await status('driver',{...fetchBooking,unexpected:true},400);pass('unexpected get fields rejected');
// All following bookings are in the future. No real user/driver data is used.
const at=new Date(clock+2*86400000).toISOString();
const offset=minutes=>new Date(Date.parse(at)+minutes*60000).toISOString();
const pendingAt=async(n,minutes,who='passenger',driverPhone='+263771000002')=>(await status(who,create(n,{pickupAt:offset(minutes),driverPhone}),200)).ride;
const p5=await pendingAt(5,0),p6=await pendingAt(6,30,'other');
const a5=(await status('driver',action('accept',p5),200)).ride;
assert.equal(bookingSlots(a5).length,4);assert(bookingSlots(a5).every(x=>t('scheduled_ride_slots').get(x.id)?.requestId===p5.requestId));pass('accepted booking reserves four private 15-minute slots');
assert(bookingSlots(a5).every(x=>t('scheduled_ride_slots').get(x.id).$permissions.length===0));pass('reservation ACL is private');
assert.equal((await status('driver',action('accept',p6),409)).error,'schedule_driver_busy');assert.equal(t('scheduled_rides').get(p6.requestId).state,'pending');pass('overlapping booking rejected and left pending');
const p7=await pendingAt(7,60);await status('driver',action('accept',p7),200);pass('aligned adjacent window accepted');
const p8=await pendingAt(8,0,'other','+263771000004');await status('otherDriver',action('accept',p8),200);pass('different driver may accept same time');
await status('passenger',action('cancel',a5),200);assert(bookingSlots(a5).every(x=>!t('scheduled_ride_slots').has(x.id)));pass('cancellation releases only own slots');
const p9=await pendingAt(9,0);await status('driver',action('accept',p9),200);pass('cancelled window can be booked again');
const p10=await pendingAt(10,180),p11=await pendingAt(11,195,'other');
const race=await Promise.all([run('driver',action('accept',p10)),run('driver',action('accept',p11))]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);assert.equal(race.find(r=>r.status===409).body.error,'schedule_driver_busy');pass('simultaneous overlapping acceptances cannot both commit');
const winner=race.find(r=>r.status===200).body.ride,loser=winner.requestId===p10.requestId?p11:p10;assert.equal(t('scheduled_rides').get(loser.requestId).state,'pending');assert([...t('scheduled_ride_slots').values()].every(r=>r.requestId!==loser.requestId));pass('losing transaction leaves no orphan reservations');
const p12=await pendingAt(12,360);breakSignal=true;await status('driver',action('accept',p12),503);breakSignal=false;assert(bookingSlots(p12).every(x=>!t('scheduled_ride_slots').has(x.id)));pass('failed signal rolls back reservations');
const a12=(await status('driver',action('accept',p12),200)).ride;breakSignal=true;await status('passenger',action('cancel',a12),503);breakSignal=false;assert(bookingSlots(a12).every(x=>t('scheduled_ride_slots').get(x.id)?.requestId===a12.requestId));pass('failed cancellation retains reservations');
assert.equal(bookingSlots({...a12,pickupAt:offset(361)}).length,5);pass('unaligned pickup reserves outward-rounded window');
await status('driver',action('accept',p12),200);assert(bookingSlots(a12).every(x=>t('scheduled_ride_slots').get(x.id)?.requestId===a12.requestId));pass('accept retry keeps same slots');
// Start, GPS, completion and PDF use the actual existing handlers, against this local fixture store.
const atStart=Date.parse(at)+360*60000, startAction=action('start',a12);
await status('driver',startAction,409);await status('passenger',startAction,403);await status('otherDriver',startAction,403);pass('early start and wrong-account starts denied');
assert.equal(await isScheduledReference({request,server:{},requestId:a12.requestId}),true);assert.equal(await isScheduledReference({request,server:{},requestId:key(999)}),false);pass('legacy entry guard identifies reserved booking references');
clock=atStart-10*60000;driverEligible=false;await status('driver',startAction,403);driverEligible=true;pass('driver verification rechecked at start');
const activeId=key(999);data('sms_driver_trip_events_v1','existing',{requestId:activeId,kind:'accepted',driverAccountId:'driver'});await status('driver',startAction,409);t('sms_driver_trip_events_v1').delete('existing');pass('driver with active trip cannot start scheduled ride');
breakSignal=true;await status('driver',startAction,503);breakSignal=false;assert(!t('ways_pickup_links').has(a12.requestId));assert(!t('online_pickups').has(a12.requestId));assert.equal(t('sms_driver_trip_events_v1').size,0);pass('failed start rolls back booking and trip records');
data('trusted_relationships','rel1',{userId:'passenger',trustedUserId:'trusted',status:'active',updatedAt:new Date(clock-1000).toISOString()});allowLegacyWrites=true;
const runWays=(id,input)=>handleWaysLink({input,id,server:{},request,reply:result,fail:(s,error)=>result(s,{error}),now:()=>clock,recordReportFix});
const runSms=(id,input)=>handleSmsTrips({input,id,server:{},request,reply:result,fail:(s,error)=>result(s,{error}),now:()=>clock,archiveCompletedTrip});
const runReport=(id,input)=>handleJourneyReports({input,id,server:{},request,reply:result,fail:(s,error)=>result(s,{error})});
assert.equal((await runWays('trusted',{op:'ways.monitor.list'})).body.journeys.length,0);pass('trusted monitoring stays inactive until explicit start');
const startRace=await Promise.all([run('driver',startAction),run('driver',startAction)]);assert(startRace.some(r=>r.status===200));assert(startRace.every(r=>[200,409].includes(r.status)));const started=startRace.find(r=>r.status===200).body.ride;assert.equal(started.state,'started');assert.equal(t('sms_driver_trip_events_v1').size,1);assert.equal(t('ways_pickup_links').get(a12.requestId).driverId,'driver');assert.equal(t('online_pickups').get(a12.requestId).pickup,a12.pickup);pass('explicit start creates one linked trip atomically');
assert.equal((await status('driver',startAction,200)).ride.startedAt,started.startedAt);assert.equal(t('sms_driver_trip_events_v1').size,1);pass('start retry does not create another trip');
assert.equal((await runWays('trusted',{op:'ways.monitor.list'})).body.journeys.length,1);assert.equal((await runWays('driver',{op:'ways.driver.active'})).body.journeys.length,1);assert(t('ways_signals').has('trusted'));pass('existing Ways activates for assigned driver and authorised contact');
await status('passenger',action('cancel',started),409);pass('active journey cannot be cancelled as a future booking');
clock+=15000;const fix=await runWays('driver',{op:'ways.location.publish',requestId:a12.requestId,lat:-17.31,lon:31.33,accuracy:12,observedAt:new Date(clock).toISOString()});assert.equal(fix.status,200,JSON.stringify(fix));assert.equal(t('ways_report_fixes').size,1);assert.equal((await runWays('trusted',{op:'ways.monitor.list'})).body.journeys[0].location.lat,-17.31);pass('real Ways handler archives and shares recorded GPS sample');
clock+=600000;const completed=await runSms('driver',{op:'smsTrip.complete',requestId:a12.requestId,cashCents:-1});assert.equal(completed.status,200,JSON.stringify(completed));assert.equal((await runWays('trusted',{op:'ways.monitor.list'})).body.journeys.length,0);assert.equal((await status('passenger',{op:'scheduledRide.get',requestId:a12.requestId},200)).ride.state,'completed');assert.equal((await status('driver',list(),200)).rides.find(r=>r.requestId===a12.requestId).state,'completed');pass('completion closes tracking and updates both booking views');
const archived=JSON.parse(t('ways_reports').get(a12.requestId).summary);assert.equal(archived.channel,'Scheduled ride');assert.equal(archived.scheduledPickupAt,a12.pickupAt);assert.equal(archived.acceptedAt,started.startedAt);assert.equal(archived.bookingAcceptedAt,a12.updatedAt);const driverPdf=await runReport('driver',{op:'report.get',requestId:a12.requestId}),trustedPdf=await runReport('trusted',{op:'report.get',requestId:a12.requestId});assert.equal(driverPdf.status,200,JSON.stringify(driverPdf));assert.equal(trustedPdf.status,200);assert.equal(driverPdf.body.base64,trustedPdf.body.base64);assert.equal((await runReport('otherDriver',{op:'report.get',requestId:a12.requestId})).status,403);pass('scheduled pickup and journey start recorded in shared private PDF');
assert.equal((await status('driver',startAction,200)).ride.state,'completed');assert.equal(t('sms_driver_trip_events_v1').size,2);pass('completed booking cannot restart on retry');
const nextTime=Math.ceil((clock+120*60000)/900000)*900000;
const q1=(await status('passenger',create(20,{pickupAt:new Date(nextTime).toISOString()}),200)).ride;
const q2=(await status('other',create(21,{pickupAt:new Date(nextTime+3600000).toISOString()}),200)).ride;
const aq1=(await status('driver',action('accept',q1),200)).ride,aq2=(await status('driver',action('accept',q2),200)).ride;
clock=nextTime+45*60000;
const raceStarts=await Promise.all([run('driver',action('start',aq1)),run('driver',action('start',aq2))]);assert.deepEqual(raceStarts.map(r=>r.status).sort(),[200,409]);assert.equal((await runWays('driver',{op:'ways.driver.active'})).body.journeys.length,1);pass('two distinct scheduled starts contend for one driver guard');
console.log('PASS '+count+' scheduled ride fixture checks; no live calls');
