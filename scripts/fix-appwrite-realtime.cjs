'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const old='if (!session)';
const fixed="if (!session && typeof window !== 'undefined' && window.localStorage)";
function patch(source){
  // Scope the edit to the fallback block in Realtime, never the HTTP client.
  const markers=[...source.matchAll(/Failed to parse cookie fallback:/g)];
  assert.equal(markers.length,1,'Expected exactly one Realtime fallback diagnostic');
  const end=markers[0].index;
  const start=source.lastIndexOf('let session = ',end);
  assert(start>=0&&end-start<2500,'Realtime session anchor differs');
  const region=source.slice(start,end);
  assert(/window\.localStorage\.getItem\(\s*['"]cookieFallback['"]\s*\)/.test(region),'Realtime fallback read differs');
  assert(/let session = this\.client\.config\.session\s*;/.test(region),'Unexpected session source');
  if(region.includes(fixed))return source;
  assert.equal(region.split(old).length,2,'Unexpected Realtime fallback guard');
  return source.slice(0,start)+region.replace(old,fixed)+source.slice(end);
}
function test(){
 const fixture=`function connected(window,client){let session = this.client.config.session;\nif (!session) {try {const cookie = JSON.parse(window.localStorage.getItem('cookieFallback') ?? '{}');session = cookie?.a_session_tisvike;} catch(error) {throw Error('Failed to parse cookie fallback:');}} return session;}`;
 const edited=patch(fixture);assert.equal(patch(edited),edited);
 const run=new Function(edited+'; return connected;')();
 const native={client:{config:{}}};assert.equal(run.call(native,{}),undefined);assert.equal(run.call(native,undefined),undefined);
 assert.equal(run.call(native,{localStorage:{getItem:k=>{assert.equal(k,'cookieFallback');return '{"a_session_tisvike":"fixture"}';}}}),'fixture');
 assert.equal(run.call({client:{config:{session:'existing'}}},{localStorage:{getItem:()=>{throw Error('must not read');}}}),'existing');
 assert.throws(()=>patch('unexpected SDK content'));
 console.log('[PASS] Native missing storage, browser fallback, explicit session, idempotency, unknown-source refusal');
}
function plan(root){
 const sdk=path.join(root,'node_modules','react-native-appwrite');const pkg=JSON.parse(fs.readFileSync(path.join(sdk,'package.json'),'utf8'));
 assert.equal(pkg.version,'3.5.2','SDK version differs; inspect before modifying');
 return ['dist/cjs/sdk.js','dist/esm/sdk.js'].map(rel=>{const file=path.join(sdk,rel),before=fs.readFileSync(file,'utf8'),after=patch(before);const result=spawnSync(process.execPath,['--input-type='+ (rel.includes('/esm/')?'module':'commonjs'),'--check'],{input:after,encoding:'utf8',maxBuffer:10*1024*1024});assert.equal(result.status,0,result.stderr||'SDK syntax check failed');return {file,before,after};});
}
function main(){
 test();const mode=process.argv[2];if(mode==='--self-test')return;
 assert(['--apply','--postinstall'].includes(mode),'Usage: node TISVIKE_Realtime_Android_Fix.cjs --apply');
 const root=process.cwd();assert.equal(JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).name,'tisvike','Not the Tisvike project');assert(fs.existsSync(path.join(root,'App.js')),'App.js missing');
 const changes=plan(root);const packageFile=path.join(root,'package.json');const hookFile=path.join(root,'scripts','fix-appwrite-realtime.cjs');const command='node scripts/fix-appwrite-realtime.cjs --postinstall';
 if(mode==='--apply'){
  const before=fs.readFileSync(packageFile,'utf8');const pkg=JSON.parse(before);pkg.scripts??={};const prior=pkg.scripts.postinstall||'';
  assert(typeof prior==='string','Unexpected postinstall script');
  if(!prior.includes(command))pkg.scripts.postinstall=prior?`${prior} && ${command}`:command;
  const after=JSON.stringify(pkg,null,2)+'\n';const helper=fs.readFileSync(__filename,'utf8');
  if(fs.existsSync(hookFile))assert.equal(fs.readFileSync(hookFile,'utf8'),helper,'Existing helper differs; no changes made');
  changes.push({file:packageFile,before,after:prior.includes(command)?before:after},{file:hookFile,before:fs.existsSync(hookFile)?helper:null,after:helper});
 }
 const pending=changes.filter(c=>c.before!==c.after);if(!pending.length){console.log('[PASS] Already patched');return;}
 const backup=path.join(root,'.tisvike-backups','realtime-android-'+Date.now());
 for(const c of pending){if(c.before===null)continue;const dest=path.join(backup,path.relative(root,c.file));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,c.before);}
 const written=[];try{for(const c of pending){written.push(c);fs.mkdirSync(path.dirname(c.file),{recursive:true});fs.writeFileSync(c.file,c.after);assert.equal(fs.readFileSync(c.file,'utf8'),c.after);console.log('[PASS] '+path.relative(root,c.file));}}catch(e){for(const c of written.reverse()){if(c.before===null)fs.rmSync(c.file,{force:true});else fs.writeFileSync(c.file,c.before);}throw e;}
 console.log('Realtime storage guard installed. Backup: '+backup+'\nRestart Metro with --clear. Live delivery has not been tested.');
}
try{main();}catch(e){console.error('[STOP] '+e.message);process.exitCode=1;}
