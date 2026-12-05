import AsyncStorage from '@react-native-async-storage/async-storage';
// M10_REGISTRATION_CACHE: presentation only; not an authorization or identity store.
const KEY='@tisvike/registration-status-v1';
const STATES=['none','pending','rejected','accepted_intake'];
const TTL=24*60*60*1000;
let owner,queue=Promise.resolve();
function serial(fn){const job=queue.catch(()=>{}).then(fn);queue=job;return job;}
export function syncRegistrationCacheOwner(account){
 const id=account?.user?.id,role=account?.role?.profile?.role;
 if(account?.status==='signedOut'||(id&&role==='user')||(account?.status==='signedIn'&&account?.role?.profile?.accountStatus==='suspended')){
  if(owner!==null){owner=null;serial(()=>AsyncStorage.removeItem(KEY)).catch(()=>{});}return;
 }
 if(!id)return;
 if(owner!==undefined&&owner!==id)serial(()=>AsyncStorage.removeItem(KEY)).catch(()=>{});
 owner=id;
}
export function validRegistrationSnapshot(x,id,now=Date.now()){
 return x?.version===1&&x.id===id&&STATES.includes(x.state)&&Number.isFinite(x.checkedAt)&&x.checkedAt>0&&x.checkedAt<=now&&now-x.checkedAt<TTL?x:null;
}
export async function readRegistrationCache(id){
 if(!id||owner!==id)return null;
 try{const raw=await serial(()=>AsyncStorage.getItem(KEY));return owner===id?validRegistrationSnapshot(JSON.parse(raw),id):null;}catch(_){return null;}
}
export function saveRegistrationCache(id,state){
 if(owner!==id||!STATES.includes(state))return Promise.resolve();
 const record={version:1,id,state,checkedAt:Date.now()};
 return serial(()=>owner===id?AsyncStorage.setItem(KEY,JSON.stringify(record)):undefined).catch(()=>{});
}
