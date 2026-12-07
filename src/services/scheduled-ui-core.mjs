import {passengerCreateFromSms} from './scheduled-sms.mjs';
export function pickupTime(day,time,now=Date.now()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^\d{2}:\d{2}$/.test(time))throw Error('Enter date YYYY-MM-DD and time HH:MM.');
 const source=day+'T'+time+':00+02:00', ms=Date.parse(source);
 if(!Number.isFinite(ms)||new Date(ms+7200000).toISOString().slice(0,16)!==day+'T'+time||ms<=now||ms>now+90*86400000)throw Error('Choose a valid future pickup within 90 days.');
 return new Date(ms).toISOString();
}
export function timeLabel(value){const ms=Date.parse(value);return Number.isFinite(ms)?new Date(ms+7200000).toISOString().slice(0,16).replace('T',' ')+' CAT':'Not recorded';}
export function makeBooking({requestId,driverPhone,pickup,drop,day,time,identification},now=Date.now()){
 const point=p=>{if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180)throw Error('Select pickup and destination on the map.');return p.lat.toFixed(6)+','+p.lon.toFixed(6);};
 return passengerCreateFromSms({requestId,pickupAt:pickupTime(day,time,now),pickupLabel:String(pickup?.label||'').trim(),pickup:point(pickup),destination:String(drop?.label||'').trim(),drop:point(drop),identification:String(identification||'').trim()},driverPhone);
}
export function validList(rows,owner,role){return Array.isArray(rows)&&rows.length<=200&&new Set(rows.map(r=>r.requestId)).size===rows.length&&rows.every(r=>r&&/^[a-f0-9]{32}$/.test(r.requestId)&&r[role==='driver'?'driverId':'passengerId']===owner&&['pending','accepted','declined','cancelled','expired','started','completed'].includes(r.state)&&Number.isFinite(Date.parse(r.pickupAt))&&Number.isFinite(Date.parse(r.updatedAt)));}
export function availableActions(r,role,now=Date.now()){if(r.state==='pending')return role==='driver'?['accept','decline','cancel']:['cancel'];if(r.state==='accepted')return role==='driver'&&now>=Date.parse(r.pickupAt)-1800000&&now<Date.parse(r.pickupAt)+7200000?['start','cancel']:['cancel'];return [];}
