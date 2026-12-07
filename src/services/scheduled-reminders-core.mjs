const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(x);
const ridOk=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
// Only call with the complete authoritative list after ALL pages have been fetched.
export function reminderSnapshot(owner,rides,now=Date.now()){
 if(!idOk(owner)||!Array.isArray(rides)||rides.length>200||!Number.isFinite(now))throw Error('Invalid reminder snapshot');
 const seen=new Set(),result=[];
 for(const r of rides){if(!r||!ridOk(r.requestId)||r.driverId!==owner||seen.has(r.requestId))throw Error('Invalid reminder owner or reference');seen.add(r.requestId);
  if(!['pending','accepted','declined','cancelled','expired','started','completed'].includes(r.state))throw Error('Invalid booking state');
  if(r.state!=='accepted')continue;
  const at=Date.parse(r.pickupAt);if(!Number.isFinite(at)||at>now+98*86400000)throw Error('Invalid pickup time');
  if(at>=now-15*60000)result.push({id:r.requestId,at});
 }
 return result;
}
