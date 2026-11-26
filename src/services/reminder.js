// Pure timer helpers. A reminder never estimates sobriety or authorizes driving.
export const DEFAULT_TIMER={duration:1800,remaining:1800,endAt:0};
export function cleanTimer(value){
  const duration=Number.isInteger(value?.duration)&&value.duration>=60&&value.duration<=14400?value.duration:1800;
  const remaining=Number.isInteger(value?.remaining)?Math.min(duration,Math.max(0,value.remaining)):duration;
  const endAt=Number.isFinite(value?.endAt)&&value.endAt>0?value.endAt:0;
  return {duration,remaining,endAt};
}
export function secondsLeft(timer,now=Date.now()){const t=cleanTimer(timer);return t.endAt?Math.max(0,Math.min(t.duration,Math.ceil((t.endAt-now)/1000))):t.remaining;}
export function startTimer(timer,now=Date.now()){const t=cleanTimer(timer),left=secondsLeft(t,now)||t.duration;return {...t,remaining:left,endAt:now+left*1000};}
export function pauseTimer(timer,now=Date.now()){const t=cleanTimer(timer);return {...t,remaining:secondsLeft(t,now),endAt:0};}
export function setDuration(seconds){return cleanTimer({duration:seconds,remaining:seconds,endAt:0});}
export function formatTimer(seconds){const n=Math.max(0,Math.floor(seconds));return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');}
export function commandIntent(text){const s=String(text||'').trim().toLowerCase().replace(/[.!?]+$/,'');return ({'get me home':'ride','safe ride home':'ride','share my location':'location','send sos':'sos','help now':'sos','call trusted contact':'call','open waze':'waze','drinking timer':'timer'})[s]||null;}
export function wazeUrl(point){const lat=point?.lat,lon=point?.lon;if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Choose a valid saved destination.');return `https://www.waze.com/ul?ll=${encodeURIComponent(lat.toFixed(6)+','+lon.toFixed(6))}&navigate=yes`;}
export function whatsappUrl(phone,text){const n=String(phone||'').replace(/[\s()-]/g,'');if(!/^\+[1-9][0-9]{6,14}$/.test(n))throw Error('Save the driver with an international number, for example +263...');return `https://wa.me/${n.slice(1)}?text=${encodeURIComponent(text)}`;}
