import assert from 'node:assert/strict';
import {handleRideBooking,transition} from './ride-booking.js';
const now=Date.parse('2026-12-06T12:00:00Z');let time=now;const future=new Date(now+300000).toISOString(),past=new Date(now-1000).toISOString();
const rows={profiles:new Map(),drivers:new Map(),driver_identity:new Map(),driver_availability:new Map(),pickup_points:new Map(),ride_bookings_v1:new Map(),ride_events_v1:new Map()};
const add=(t,id,data)=>rows[t].set(id,{$id:id,$permissions:[],...data});
add('profiles','mary',{role:'user',accountStatus:'active',region:'Bindura',fullName:'Passenger'});
add('profiles','other',{role:'user',accountStatus:'active',region:'Bindura',fullName:'Other passenger'});
add('profiles','driver1',{role:'driver',accountStatus:'active',region:'Bindura',fullName:'Driver'});
add('drivers','d1',{accountId:'driver1',archived:false,region:'Bindura',pickupPointId:'bar1',displayName:'Driver',vehicle:'Toyota',plate:'ABC 1234'});
add('driver_identity','d1',{reviewedBy:'reviewer',reviewedAt:past,licenceExpiresAt:'2028-01-01T00:00:00Z',nationalIdNumber:'fixture',licenceNumber:'fixture'});
add('driver_availability','driver1',{approved:true,driverId:'d1',pickupPointId:'bar1',expiresAt:future});
add('pickup_points','bar1',{active:true,archived:false,region:'Bindura',name:'Registered pickup',latitude:-17.3,longitude:31.3});
let seq=0,aclBad=false,commitFail=false;const txs=new Map();
const ok=(status,body)=>({status,body});const missing=()=>ok(404,{type:'row_not_found'});const indexes={active_passenger:['unique',['activePassenger']],active_driver:['unique',['activeDriver']],passenger_history:['key',['passengerId']],driver_history:['key',['driverAccountId']]};
async function request(path,auth,method='GET',data){
 if(path==='/tablesdb/transactions'&&method==='POST'){const id='tx'+(++seq);txs.set(id,[]);return ok(201,{$id:id,status:'pending'});}
 if(path.startsWith('/tablesdb/transactions/')){const tx=path.split('/').at(-1);if(data.rollback){txs.delete(tx);return ok(200,{status:'rolled_back'});}if(commitFail)return ok(409,{});const ops=txs.get(tx);for(const op of ops){if(op.method==='POST'&&rows[op.t].has(op.id))return ok(409,{});}for(const op of ops){if(op.method==='POST')add(op.t,op.id,op.data);else Object.assign(rows[op.t].get(op.id),op.data);}txs.delete(tx);return ok(200,{status:'committed'});}
 const [base,query]=path.split('?');const [, , , ,t,part,key]=base.split('/');
 if(!rows[t])throw Error('unexpected '+path);
 if(!part)return ok(200,{$id:t,enabled:true,rowSecurity:true,$permissions:aclBad&&t==='ride_bookings_v1'?['read("any")']:[]});
 if(part==='indexes'){const i=indexes[key];return i?ok(200,{status:'available',type:i[0],attributes:i[1]}):missing();}
 if(method==='GET'){if(key)return rows[t].has(key)?ok(200,structuredClone(rows[t].get(key))):missing();let all=[...rows[t].values()];for(const s of (query||'').split('&')){if(!s)continue;const q=JSON.parse(decodeURIComponent(s.slice(s.indexOf('=')+1)));if(q.method==='equal')all=all.filter(r=>q.values.includes(r[q.attribute]));}return ok(200,{rows:structuredClone(all)});}
 const id=key||data.rowId;
 if(data.transactionId){const tx=txs.get(data.transactionId);if(method==='POST'&&rows[t].has(id))return ok(409,{});tx.push({t,id,method,data:data.data});return ok(method==='POST'?201:200,{$id:id,...data.data});}
 if(method==='POST'){if(rows[t].has(id)||[...rows[t].values()].some(r=>r.activePassenger===data.data.activePassenger||r.activeDriver===data.data.activeDriver))return ok(409,{});add(t,id,data.data);return ok(201,rows[t].get(id));}
 throw Error('unexpected write');
}
const go=(id,input)=>handleRideBooking({input,id,server:{},request,reply:(status,body)=>({status,body}),fail:(status,error)=>({status,error}),now:()=>time});
const create=(requestKey='one')=>({op:'ride.request',requestKey,driverId:'d1',pointId:'bar1',destination:'Home',destLat:-17.31,destLon:31.31});
const action=(rideId,expectedState,action)=>({op:'ride.action',rideId,expectedState,action});
function check(condition,label){assert(condition,label);console.log('PASS '+label);}
let r=await go('mary',create());check(r.status===200&&r.body.ride.state==='requested','eligible passenger request');const id=r.body.ride.id;
check((await go('mary',create())).body.ride.id===id,'idempotent retry');check((await go('other',create('two'))).status===409,'driver active uniqueness');check((await go('mary',create('three'))).status===409,'passenger active uniqueness');
check((await go('driver1',create())).status===403,'driver cannot request passenger booking');check((await go('other',action(id,'requested','cancel'))).status===403,'unrelated user blocked');check((await go('other',{op:'ride.list'})).body.rides.length===0,'account-scoped listing');check((await go('driver1',{op:'ride.list'})).body.rides[0].id===id,'driver sees own request');check((await go('mary',action(id,'requested','accept'))).status===409,'passenger cannot accept');
aclBad=true;check((await go('mary',{op:'ride.list'})).status===503,'public table rejected');aclBad=false;
commitFail=true;check((await go('driver1',action(id,'requested','accept'))).status===409&&rows.ride_bookings_v1.get(id).state==='requested','failed transaction does not advance state');commitFail=false;
const results=await Promise.all([go('driver1',action(id,'requested','accept')),go('mary',action(id,'requested','cancel'))]);check(results.filter(x=>x.status===200).length===1,'competing transitions admit one winner');
let current=rows.ride_bookings_v1.get(id).state;
if(current==='cancelled'){r=await go('mary',create('four'));assert.equal(r.status,200);current='requested';}
const rideId=current==='requested'?r.body.ride.id:id;
if(current==='requested'){r=await go('driver1',action(rideId,'requested','accept'));assert.equal(r.status,200);}
check((await go('driver1',action(rideId,'accepted','complete'))).status===409,'cannot skip journey states');
for(const [state,op,next] of [['accepted','arrive','arrived'],['arrived','start','in_progress'],['in_progress','complete','completed']]){r=await go('driver1',action(rideId,state,op));check(r.status===200&&r.body.ride.state===next,'transition '+next);}
check((await go('driver1',action(rideId,'in_progress','complete'))).status===409,'stale transition rejected');
r=await go('mary',create('expiry'));assert.equal(r.status,200);const expId=r.body.ride.id;time=now+130000;check((await go('driver1',action(expId,'requested','accept'))).status===409,'expired ride cannot be accepted');check((await go('mary',action(expId,'requested','expire'))).body.ride.state==='expired','expired request releases booking');
rows.driver_availability.get('driver1').approved=false;check((await go('mary',create('denied'))).status===409,'unapproved driver rejected');
check(transition('completed','driver','accept',false)===null,'terminal ride immutable');
console.log('PASS simulated Safe Ride server integration; no live Appwrite requests.');
