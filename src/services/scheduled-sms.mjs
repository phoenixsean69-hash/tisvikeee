// Versioned SMS transport for scheduled rides. SMS is not authenticated cloud evidence.
const rid=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const phone=v=>String(v||'').replace(/[ ()-]/g,'').replace(/^0(\d{9})$/,'+263$1').replace(/^263(\d{9})$/,'+263$1');
const validPhone=v=>/^\+263\d{9}$/.test(phone(v));
const field=(v,min,max)=>typeof v==='string'&&v.length>=min&&v.length<=max&&v===v.trim()&&/^[\x20-\x7e]*$/.test(v);
const coordinate=v=>typeof v==='string'&&v.length<=64&&/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(v)&&v.split(',').map(Number).every((n,i)=>Number.isFinite(n)&&Math.abs(n)<=(i?180:90));
const timestamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const names=['pickupAt','pickupLabel','pickup','destination','drop','identification'];
function validFields(v){return timestamp(v?.pickupAt)&&field(v.pickupLabel,2,100)&&coordinate(v.pickup)&&field(v.destination,2,64)&&coordinate(v.drop)&&field(v.identification,0,200);}
function requireThat(v,message){if(!v)throw Error(message);}
export function scheduledSmsRequest(ride){requireThat(rid(ride?.requestId)&&validFields(ride),'Invalid planned ride details');return ['TISVIKE PLAN V1 '+ride.requestId,'Time UTC: '+ride.pickupAt,'Pickup: '+ride.pickupLabel,'Pickup GPS: '+ride.pickup,'Destination: '+ride.destination,'Drop GPS: '+ride.drop,'Clothing: '+ride.identification].join('\n');}
export function scheduledSmsReply(requestId,decision){requireThat(rid(requestId)&&['accept','decline','cancel'].includes(decision),'Invalid planned ride response');return 'TISVIKE PLAN REPLY V1 '+requestId+' '+decision.toUpperCase();}
export function parseScheduledSms(body){
 if(typeof body!=='string'||body.length>1024)return null;
 const clean=body.replace(/\r\n/g,'\n').replace(/\n$/,'');
 const response=/^TISVIKE PLAN REPLY V1 ([a-f0-9]{32}) (ACCEPT|DECLINE|CANCEL)$/.exec(clean);
 if(response)return {type:'reply',requestId:response[1],decision:response[2].toLowerCase()};
 const lines=clean.split('\n'),head=/^TISVIKE PLAN V1 ([a-f0-9]{32})$/.exec(lines[0]);if(!head||lines.length!==7)return null;
 const prefixes=['Time UTC: ','Pickup: ','Pickup GPS: ','Destination: ','Drop GPS: ','Clothing: '];
 if(prefixes.some((p,i)=>!lines[i+1].startsWith(p)))return null;
 const r={type:'request',requestId:head[1],...Object.fromEntries(names.map((k,i)=>[k,lines[i+1].slice(prefixes[i].length)]))};return validFields(r)?r:null;
}
export function passengerCreateFromSms(ride,driverPhone){requireThat(rid(ride?.requestId)&&validFields(ride)&&validPhone(driverPhone),'Invalid pending scheduled ride');return {op:'scheduledRide.create',requestId:ride.requestId,driverPhone:phone(driverPhone),...Object.fromEntries(names.map(k=>[k,ride[k]]))};}
// A native SMS inbox must supply the actual originating address, never one parsed from the message body.
export function provisionalSms(body,sender,owner,role,now=Date.now()){
 const message=parseScheduledSms(body);requireThat(message&&validPhone(sender)&&typeof owner==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(owner)&&['user','driver'].includes(role),'Invalid SMS booking');
 requireThat(message.type!=='request'||role==='driver','Only the driver can receive a booking');
 requireThat(message.type!=='request'||Date.parse(message.pickupAt)>now,'Scheduled pickup time has passed');
 return {...message,owner,role,sender:phone(sender),receivedAt:new Date(now).toISOString(),status:'provisional'};
}
// Reconciliation never creates a cloud booking on behalf of an SMS sender. The passenger must sync their own request first.
export function driverReconciliation(receipt,cloud,owner,decision,now=Date.now()){
 requireThat(receipt?.type==='request'&&receipt.status==='provisional'&&receipt.owner===owner&&receipt.role==='driver'&&validPhone(receipt.sender)&&validFields(receipt)&&rid(receipt.requestId),'Invalid local booking');
 requireThat(['accept','decline'].includes(decision),'Explicit driver decision required');
 const ride=cloud?.ride;
 requireThat(cloud?.ok===true&&ride?.requestId===receipt.requestId&&ride.driverId===owner&&validPhone(cloud.peerPhone)&&phone(cloud.peerPhone)===receipt.sender&&names.every(k=>k==='pickupAt'?new Date(ride[k]).toISOString()===receipt[k]:ride[k]===receipt[k]),'Cloud booking does not match SMS; keep provisional');
 const target=decision==='accept'?'accepted':'declined';
 if(ride.state===target)return {status:'confirmed',command:null};
 requireThat(ride.state==='pending'&&Date.parse(ride.pickupAt)>now&&typeof ride.updatedAt==='string'&&Number.isFinite(Date.parse(ride.updatedAt)),'Booking no longer pending; refresh');
 return {status:'ready',command:{op:'scheduledRide.'+decision,requestId:ride.requestId,version:ride.updatedAt}};
}
export function passengerReplyStatus(receipt,cloud,owner){
 requireThat(receipt?.type==='reply'&&receipt.status==='provisional'&&receipt.owner===owner&&receipt.role==='user'&&validPhone(receipt.sender),'Invalid local response');
 const ride=cloud?.ride;requireThat(cloud?.ok===true&&ride?.requestId===receipt.requestId&&ride.passengerId===owner&&validPhone(cloud.peerPhone)&&phone(cloud.peerPhone)===receipt.sender,'Cloud response does not match SMS');
 const target={accept:'accepted',decline:'declined',cancel:'cancelled'}[receipt.decision];requireThat(target,'Invalid SMS decision');return ride.state===target?'confirmed':'provisional';
}
