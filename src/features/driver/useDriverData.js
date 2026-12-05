import {useEffect,useState} from 'react';
import {getAvailabilityService} from '../../config/appwrite';
import {readActivity,saveActivity,validActivity,clearActivity} from '../auth/activity-cache';
import {readVehicle,saveVehicle,validVehicle,clearVehicle} from '../auth/vehicle-cache';
const adapters={activity:{op:'activity.test.get',read:readActivity,save:saveActivity,valid:validActivity,clear:clearActivity},vehicle:{op:'vehicle.get',read:readVehicle,save:saveVehicle,valid:validVehicle,clear:clearVehicle}};
// M12: a single app-level snapshot per dataset, shared by all driver screens.
export default function useDriverData(kind,account,enabled){
 const id=enabled?account?.user?.id:null,online=!!id&&account.status==='signedIn'&&account.onlineConfirmed===true;
 const a=adapters[kind], [snapshot,setSnapshot]=useState(null),[state,setState]=useState('loading'),[rev,setRev]=useState(0);
 useEffect(()=>{
  let alive=true;if(!id){setSnapshot(null);setState('idle');return;}
  async function load(){
   setState(online?'loading':'offline');
   const cached=await a.read(id);if(!alive)return;
   if(cached)setSnapshot(prev=>a.valid(prev?.data,id)&&prev.checkedAt>=cached.checkedAt?prev:cached);
   if(!online)return;
   try{
    const data=await getAvailabilityService().run({op:a.op});if(!a.valid(data,id))throw Error('invalid_driver_data');
    if(alive){setSnapshot({data,checkedAt:Date.now()});setState('ready');await a.save(id,data);}
   }catch(e){if(alive){setState('error');if(['access_denied','sign_in_required','active_driver_required'].includes(e.message)){setSnapshot(null);await a.clear(id);}}}
  }
  load();return()=>{alive=false;};
 },[id,online,rev,kind]);
 const data=id&&a.valid(snapshot?.data,id)?snapshot.data:null;
 return {data,state,online,checkedAt:data?snapshot.checkedAt:null,refresh:()=>{if(online)setRev(v=>v+1);else account.run('refresh');}};
}
