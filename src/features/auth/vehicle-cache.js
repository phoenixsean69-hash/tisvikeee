import AsyncStorage from '@react-native-async-storage/async-storage';
// M12: presentation only, account-bound and cleared on sign-out or owner change.
const KEY='@tisvike/driver-vehicle-v1';
let owner,queue=Promise.resolve();
function serial(fn){const p=queue.catch(()=>{}).then(fn);queue=p;return p;}
export function syncVehicleOwner(account){
 const id=account?.user?.id,p=account?.role?.profile;
 if(!id&&account?.status!=='signedOut')return;
 if(id&&!p&&account.status!=='signedOut'&&account.role?.status!=='missing')return;
 const next=id&&p?.id===id&&p.role==='driver'&&p.accountStatus==='active'&&['signedIn','cached'].includes(account.status)?id:null;
 if(next!==owner){if(next===null||owner!==undefined)serial(()=>AsyncStorage.removeItem(KEY)).catch(()=>{});owner=next;}
}
export function validVehicle(x,id){
 if(!id||x?.ok!==true||x.accountId!==id)return false;
 if(x.vehicle===null)return true;
 const v=x.vehicle;
 return !!v&&['id','model','plate','color','vehicleClass','region','pickupName','licenceClass'].every(k=>typeof v[k]==='string'&&v[k].length<=180)&&!!v.id&&!!v.model&&!!v.plate&&typeof v.pickupActive==='boolean'&&Number.isFinite(Date.parse(v.licenceExpiresAt));
}
export async function readVehicle(id){try{const x=JSON.parse(await serial(()=>AsyncStorage.getItem(KEY)));return owner===id&&validVehicle(x?.data,id)&&Number.isFinite(x.checkedAt)&&x.checkedAt>0&&x.checkedAt<=Date.now()?x:null;}catch(_){return null;}}
export function saveVehicle(id,data){if(owner!==id||!validVehicle(data,id))return Promise.resolve();return serial(()=>owner===id?AsyncStorage.setItem(KEY,JSON.stringify({data,checkedAt:Date.now()})):undefined).catch(()=>{});}
export function clearVehicle(id){if(owner===id)return serial(()=>AsyncStorage.removeItem(KEY)).catch(()=>{});return Promise.resolve();}
