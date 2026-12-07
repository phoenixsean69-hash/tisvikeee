// Shared map document: only finite coordinates cross the bridge. No account data.
export const validMapPoint=p=>!!p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180;
export function tileProvider(value,development=false){
 const v=String(value||'').replace(/\/$/,'');
 return /^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[A-Za-z0-9_.-]+)*$/.test(v)?v:development?'https://tile.openstreetmap.org':'';
}
export function mapDocument(mode,tiles){
 if(!['picker','live'].includes(mode)||tiles&&!/^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[A-Za-z0-9_.-]+)*$/.test(tiles))throw Error('Invalid map configuration');
 return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://unpkg.com; style-src 'unsafe-inline' https://unpkg.com; img-src https://unpkg.com ${tiles||''} data:; connect-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<style>html,body,#map{height:100%;width:100%;margin:0;overflow:hidden;background:#e9eef2}#map{touch-action:none}.leaflet-container{font:12px sans-serif}#notice{position:absolute;z-index:950;top:10px;left:52px;right:10px;background:white;padding:8px;border-radius:6px;font:12px sans-serif;pointer-events:none;display:none}#follow{position:absolute;right:10px;top:10px;z-index:950;background:white;color:#082b58;border:1px solid #b9c6d1;border-radius:6px;padding:10px;font:bold 12px sans-serif;display:none}#cross{position:absolute;left:50%;top:50%;transform:translate(-50%,-100%);width:32px;height:42px;z-index:900;display:none;pointer-events:none}.vehicle{border-radius:50%;background:#124B9D;border:3px solid white;color:white;text-align:center;box-sizing:border-box;font-size:22px;line-height:32px}.leaflet-control-attribution{font-size:10px}</style></head><body><div id="map"></div><div id="notice"></div><button id="follow" type="button">Follow driver</button><svg id="cross" viewBox="0 0 32 42"><path d="M16 41 C12 32 1 23 1 16 A15 15 0 1 1 31 16 C31 23 20 32 16 41Z" fill="#082b58" stroke="white" stroke-width="2"/><circle cx="16" cy="15" r="5" fill="white"/></svg>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script><script>
(function(){
 var mode=${JSON.stringify(mode)},base=${JSON.stringify(tiles)},selected=false,revision=0,marker=null,circle=null,following=true,latest=null,resizeTimer;
 function send(data){var text=JSON.stringify(data);if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(text);}else if(parent!==window){parent.postMessage(text,'*');}}
 function note(message){var n=document.getElementById('notice');n.textContent=message;n.style.display=message?'block':'none';}
 function valid(p){return p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180;}
 try{
 var map=L.map('map',{inertia:true,inertiaDeceleration:3000,zoomAnimation:true,fadeAnimation:false,markerZoomAnimation:false,worldCopyJump:true,preferCanvas:true,zoomControl:true,maxZoom:19,minZoom:3}).setView([-19,29.8],7);
 var pin=document.getElementById('cross'),follow=document.getElementById('follow');
 if(base){var layer=L.tileLayer(base+'/{z}/{x}/{y}.png',{maxZoom:19,detectRetina:false,updateWhenIdle:true,updateWhenZooming:false,keepBuffer:2,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);layer.on('tileerror',function(){note('Some street tiles could not load.');});layer.on('load',function(){note('');});}else note('Street map provider not configured. Coordinates remain available.');
 function emit(){if(mode!=='picker'||!selected)return;var p=map.getCenter().wrap();send({type:'point',lat:p.lat,lon:p.lng,revision:revision});}
 function mark(){selected=true;pin.style.display='block';}
 function moving(){if(mode==='picker'){mark();send({type:'moving',revision:revision});}else {following=false;follow.style.display='block';}}
 map.on('dragstart',moving);map.on('zoomstart',function(){if(mode==='picker'&&selected)send({type:'moving',revision:revision});});map.on('moveend',emit);
 if(mode==='picker')map.on('click',function(e){map.stop();mark();send({type:'moving',revision:revision});map.panTo(e.latlng,{animate:true,duration:0.18});if(map.getCenter().distanceTo(e.latlng)<0.1)emit();});
 follow.onclick=function(){following=true;follow.style.display='none';if(latest)map.panTo(latest,{animate:true,duration:.25});};
 function command(p){if(!valid(p))return;var xy=L.latLng(p.lat,p.lon);
  if(mode==='picker'&&p.type==='jump'&&Number.isSafeInteger(p.revision)){map.stop();revision=p.revision;mark();map.setView(xy,16,{animate:false});emit();}
  if(mode==='live'&&p.type==='fix'&&Number.isFinite(p.accuracy)&&p.accuracy>=0&&p.accuracy<=10000){latest=xy;if(!marker){marker=L.marker(xy,{icon:L.divIcon({className:'vehicle',html:'&#128663;',iconSize:[38,38],iconAnchor:[19,19]})}).addTo(map);circle=L.circle(xy,{radius:p.accuracy,color:'#124B9D',weight:1,fillOpacity:.1}).addTo(map);map.setView(xy,16,{animate:false});}else{marker.setLatLng(xy);circle.setLatLng(xy).setRadius(p.accuracy);if(following&&!map.getBounds().pad(-.25).contains(xy))map.panTo(xy,{animate:true,duration:.25});}}
 }
 window.tisvikeCommand=command;window.addEventListener('message',function(e){if(e.source!==parent)return;try{command(JSON.parse(e.data));}catch(_){}});
 window.addEventListener('resize',function(){clearTimeout(resizeTimer);resizeTimer=setTimeout(function(){map.invalidateSize({pan:false,debounceMoveend:true});},80);});
 send({type:'ready'});
 }catch(e){note('Map could not load. Check your connection.');send({type:'error'});}
})();</script></body></html>`;
}
