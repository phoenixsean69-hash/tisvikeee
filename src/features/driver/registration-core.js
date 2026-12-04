export const EVIDENCE=[['NATIONAL_ID_FRONT','National ID - front'],['NATIONAL_ID_BACK','National ID - back'],['LICENCE_FRONT','Driving licence - front'],['LICENCE_BACK','Driving licence - back'],['DRIVER_HOLDING_ID','Driver holding national ID']];
export const CLASSES=['Hatchback','Sedan','MPV','Station wagon','SUV','Minibus','Other'];
export const FIELDS=[['displayName','Driver full name',120],['region','Town / region',100],['contact','Contact number',20],['nationalIdRef','National ID reference',80],['licenceNumber','Driving licence number',80],['licenceClass','Declared licence class',40],['licenceExpiry','Declared licence expiry',10],['vehicle','Vehicle make and model',100],['vehicleColor','Vehicle colour',40],['vehicleClass','Vehicle class',40],['plate','Registration plate',20],['pickupPoint','Preferred pickup point',120]];
export function normalizeRegistration(input){
 const d={};for(const [k,label,max] of FIELDS){const v=typeof input?.[k]==='string'?input[k].trim().replace(/\s+/g,' '):'';if(!v||v.length>max||!/^[\x20-\x7e]+$/.test(v))throw Error('Enter a valid '+label+' (maximum '+max+' characters; Latin letters and numbers).');d[k]=v;}
 d.contact=d.contact.replace(/[ ()-]/g,'');if(!/^\+263\d{9}$/.test(d.contact))throw Error('Use a Zimbabwe mobile number beginning +263.');
 d.plate=d.plate.toUpperCase();if(!/^[A-Z0-9 -]{3,20}$/.test(d.plate))throw Error('Check registration plate.');
 if(!CLASSES.includes(d.vehicleClass))throw Error('Choose a vehicle class.');
 const t=Date.parse(d.licenceExpiry+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(d.licenceExpiry)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==d.licenceExpiry||d.licenceExpiry<new Date().toISOString().slice(0,10))throw Error('Enter a valid, unexpired licence date (YYYY-MM-DD).');
 return d;
}
export function evidenceComplete(images){return EVIDENCE.every(([k])=>typeof images?.[k]?.base64==='string'&&images[k].base64.length>100&&images[k].base64.length<=1500000&&images[k].base64.startsWith('/9j/'))&&new Set(EVIDENCE.map(([k])=>images[k].base64)).size===EVIDENCE.length;}
export function registrationLines(d){return FIELDS.map(([k,label])=>label+': '+d[k]);}
