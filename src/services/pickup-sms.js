// Offline transport protocol. No account lookup, data connection, or Appwrite call.
const coords=(lat,lon)=>typeof lat==='number'&&typeof lon==='number'&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
const label=x=>String(x||'').replace(/[^ -~]/g,' ').replace(/\s+/g,' ').trim().slice(0,64);
export function createPickupSms(place,location,id){
 if(!/^[a-f0-9]{32}$/.test(id)||!coords(place?.lat,place?.lon)||label(place?.label).length<2)throw Error('Choose a saved destination first.');
 const p=location?.coords;const pickup=coords(p?.latitude,p?.longitude)?`${p.latitude.toFixed(6)},${p.longitude.toFixed(6)}`:'UNKNOWN';
 return `TISVIKE PICKUP V1 ${id}\nPickup: ${pickup}\nDestination: ${label(place.label)}\nDrop: ${place.lat.toFixed(6)},${place.lon.toFixed(6)}\nPlease call me to confirm safe pickup.`;
}
export function pickupReply(id,accepted){if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid pickup request');return accepted?`TISVIKE: I accepted your pickup request ${id.slice(0,8)}. Please call me to confirm the pickup and that I can drive safely.`:`TISVIKE: I cannot collect you for request ${id.slice(0,8)}. Please contact another trusted sober driver.`;}
export function cashCents(value){if(value.trim()==='')return -1;if(!/^(?:0|[1-9]\d{0,3})(?:\.\d{1,2})?$/.test(value.trim()))throw Error('Enter actual cash received in USD, or leave blank.');const [a,b='']=value.trim().split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
