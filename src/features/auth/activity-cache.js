import AsyncStorage from '@react-native-async-storage/async-storage';
// M11B: local development activity, never authorization.
const KEY='@tisvike/driver-test-activity-v1';
const ACCOUNT='6b13b90900002349f633';
let owner,queue=Promise.resolve();
function serial(fn){const p=queue.catch(()=>{}).then(fn);queue=p;return p;}
export function syncActivityOwner(account){
 const id=account?.user?.id;
 if(!id&&account?.status!=='signedOut')return;
 if(id===ACCOUNT&&!account?.role?.profile&&account?.status!=='signedOut')return;
 const next=id===ACCOUNT&&account?.role?.profile?.role==='driver'&&account?.role?.profile?.accountStatus==='active'&&['signedIn','cached'].includes(account.status)?id:null;
 if(next!==owner){if(next===null||owner!==undefined)serial(()=>AsyncStorage.removeItem(KEY)).catch(()=>{});owner=next;}
}
export function validActivity(x,id){
 const check=(r,status)=>r&&typeof r.id==='string'&&typeof r.pickupName==='string'&&typeof r.destination==='string'&&Number.isFinite(Date.parse(r.occurredAt))&&Number.isSafeInteger(r.distanceMetres)&&r.distanceMetres>=0&&Number.isSafeInteger(r.fareCents)&&r.fareCents>=0&&r.status===status;
 return id===ACCOUNT&&x?.ok===true&&x.developmentOnly===true&&x.accountId===id&&Array.isArray(x.trips)&&x.trips.length<=100&&x.trips.every(r=>check(r,'sample_completed'))&&Array.isArray(x.requests)&&x.requests.length<=100&&x.requests.every(r=>check(r,'sample_pending'))&&x.grossCents===x.trips.reduce((s,r)=>s+r.fareCents,0);
}
export async function readActivity(id){try{const x=JSON.parse(await serial(()=>AsyncStorage.getItem(KEY)));return owner===id&&validActivity(x?.data,id)&&Number.isFinite(x.checkedAt)&&x.checkedAt>0&&x.checkedAt<=Date.now()?x:null;}catch(_){return null;}}
export function saveActivity(id,data){if(owner!==id||!validActivity(data,id))return Promise.resolve();return serial(()=>owner===id?AsyncStorage.setItem(KEY,JSON.stringify({data,checkedAt:Date.now()})):undefined).catch(()=>{});}

export function clearActivity(id){if(owner===id) return serial(()=>AsyncStorage.removeItem(KEY)).catch(()=>{});return Promise.resolve();}
