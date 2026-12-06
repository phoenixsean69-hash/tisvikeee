import fs from 'node:fs';import path from 'node:path';import {buildGraph,validatePack} from '../src/services/offline-ways.js';
const args=process.argv.slice(2),bounds=(args.find(x=>x.startsWith('--bounds='))?.slice(9)||'-17.36,31.27,-17.22,31.43').split(',').map(Number),label=args.find(x=>x.startsWith('--label='))?.slice(8)||'Bindura';const file=args.find(x=>x.startsWith('--file='))?.slice(7);
if(bounds.length!==4||!bounds.every(Number.isFinite)||bounds[0]<-90||bounds[2]>90||bounds[1]<-180||bounds[3]>180||bounds[0]>=bounds[2]||bounds[1]>=bounds[3]||bounds[2]-bounds[0]>.4||bounds[3]-bounds[1]>.4)throw Error('Use a local bounding box: south,west,north,east; max 0.4 degrees each');
if(!fs.existsSync('app.json'))throw Error('Run from Tisvike root');
// WAYS_OVERPASS_FAILOVER_V1: public road-data acquisition only.
function graphFrom(raw){
  const graph=buildGraph(raw,bounds,label,Date.parse(raw.osm3s?.timestamp_osm_base)||Date.now());
  if(!validatePack(graph))throw Error('Invalid road pack');
  return graph;
}
let graph;
if(file){graph=graphFrom(JSON.parse(fs.readFileSync(file,'utf8')));}
else{
  const b=bounds.join(',');
  const q=`[out:json][timeout:90];(way[highway](${b});relation["type"~"^restriction"](${b}););(._;>;);out body;`;
  const servers=['https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter'];
  const failures=[];
  for(const server of servers){
    try{
      console.log('Downloading '+label+' public road data from '+new URL(server).host+' (PC only)');
      const url=new URL(server);url.searchParams.set('data',q);
      const r=await fetch(url,{headers:{'User-Agent':'Tisvike-Offline-Ways/1.1','Accept':'application/json'},signal:AbortSignal.timeout(120000)});
      if(!r.ok)throw Error('HTTP '+r.status);
      const text=await r.text();
      if(text.length>50_000_000)throw Error('Road extract too large');
      graph=graphFrom(JSON.parse(text));
      break;
    }catch(e){const msg=new URL(server).host+': '+e.message;failures.push(msg);console.warn('Download attempt failed: '+msg);}
  }
  if(!graph)throw Error('All road sources failed. Existing road pack unchanged. '+failures.join('; ')+'; supply a complete OSM JSON export with --file=');
}
const p='src/data/ways-road-pack.json',temp=p+'.tmp';fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(temp,JSON.stringify(graph));fs.renameSync(temp,p);console.log('PASS '+graph.label+' road pack: '+graph.points.length+' nodes, '+graph.edges.length+' directed links, '+Math.round(fs.statSync(p).size/1024)+' KB. Copyright OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright.');
