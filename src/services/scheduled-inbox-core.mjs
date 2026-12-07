import {provisionalSms} from './scheduled-sms.mjs';
const ownerOk=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(x);
export function decodeScheduledInbox(raw,owner,role,now=Date.now()){
 if(!ownerOk(owner)||!['user','driver'].includes(role))throw Error('Invalid inbox account');
 const obj=typeof raw==='string'?JSON.parse(raw):raw;
 if(!obj||typeof obj.enabled!=='boolean'||!Array.isArray(obj.items)||obj.items.length>200)throw Error('Invalid scheduled inbox');
 const items=[],seen=new Set();
 for(const row of obj.items){try{
  if(!Number.isSafeInteger(row.receivedAt)||row.receivedAt>now||now-row.receivedAt>97*86400000)continue;
  const item=provisionalSms(row.body,row.sender,owner,role,row.receivedAt);
  if(item.requestId!==row.requestId||item.type!==row.type||(item.decision||'')!==(row.decision||''))continue;
  if(item.type==='request'&&(Date.parse(item.pickupAt)-row.receivedAt>90*86400000||now>Date.parse(item.pickupAt)+7*86400000))continue;
  if(item.type==='reply'&&(now-row.receivedAt>7*86400000||role==='driver'&&item.decision!=='cancel'))continue;
  const key=[item.requestId,item.sender,item.type,item.decision||''].join(':');if(seen.has(key))continue;seen.add(key);
  items.push({...item,expired:item.type==='request'&&Date.parse(item.pickupAt)<=now});
 }catch{}}
 return {enabled:obj.enabled,items:items.sort((a,b)=>Date.parse(b.receivedAt)-Date.parse(a.receivedAt))};
}
