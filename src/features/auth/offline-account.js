// Cached workspace is for local UI only. Never use it as server authorization.
export const CACHE_KEY='@tisvike/account-workspace-v1';
const emptyRole={owner:null,status:'idle',profile:null,message:''};
const blank=(status='checking',message='')=>({status,user:null,busy:false,message,onlineConfirmed:false,role:emptyRole});
export function decodeWorkspace(raw){
 try{
  const x=JSON.parse(raw);if(x?.version!==1)return null;
  if(x.kind==='signedOut')return {version:1,kind:'signedOut'};
  const u=x.user,p=x.profile;
  if(x.kind!=='workspace'||!u||typeof u.id!=='string'||!u.id||u.id.length>36||typeof u.name!=='string'||u.name.length>128||!p||p.id!==u.id||!['user','driver','trusted_user'].includes(p.role)||p.accountStatus!=='active'||!Number.isFinite(x.confirmedAt)||x.confirmedAt<=0)return null;
  return {version:1,kind:'workspace',user:{id:u.id,name:u.name,emailVerified:u.emailVerified===true},profile:{id:p.id,role:p.role,accountStatus:'active'},confirmedAt:x.confirmedAt};
 }catch(_){return null;}
}
export function encodeWorkspace(user,profile,confirmedAt=Date.now()){
 return decodeWorkspace(JSON.stringify({version:1,kind:'workspace',user:{id:user.id,name:user.name||'',emailVerified:user.emailVerified===true},profile,confirmedAt}));
}
export function temporaryFailure(e){
 // Explicit rejection or malformed profile is not a connectivity failure.
 const n=e?.code;
 if(e?.profileCode?.startsWith('invalid_profile')||e?.profileCode?.startsWith('sign_in_required'))return false;
 if(Number.isInteger(n)&&n>=100)return n===408||n===429||n>=500;
 if(n===0)return true;
 return /network request failed|fetch failed|failed to fetch|timed? ?out|timeout|offline|connection lost|could not connect|network error/i.test(String(e?.message||''));
}
export function decodeWorkspaceExecution(e){
 const n=e?.responseStatusCode;
 let body;try{body=JSON.parse(e?.responseBody||'');}catch(_){}
 if(n===200&&e.status==='completed'&&body?.ok===true)return body;
 const known=['sign_in_required','invalid_profile','role_already_selected','invalid_profile_details','invalid_request','method_not_allowed','service_unavailable','profile_store_unavailable'];
 const code=known.includes(body?.error)?body.error:'unexpected_response';
 const err=Error('Profile request failed');err.profileCode=code;err.code=Number.isInteger(n)&&n>=100?n:400;throw err;
}
export function createWorkspaceController({storage,auth,profile,validateProfile,validCredentials,validDetails,diagnostic,readTimeout=10000}){
 let state=blank(),snapshot=null,started=false,booting=true,epoch=0,refreshing=null,mutating=false,pendingSignOut=false,queue=Promise.resolve();
 const subscribers=new Set();const emit=next=>{state=next;for(const fn of subscribers)fn(state);};
 const store=value=>{const task=queue.catch(()=>{}).then(()=>value===null?storage.removeItem(CACHE_KEY):storage.setItem(CACHE_KEY,JSON.stringify(value)));queue=task;return task;};
 const timed=fn=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Network timeout')),readTimeout);Promise.resolve().then(fn).then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});});
 const cached=(s,msg='Saved account. Online services need a connection.')=>({status:'cached',user:s.user,busy:false,message:msg,onlineConfirmed:false,role:{owner:s.user.id,status:'cached',profile:s.profile,message:''}});
 const live=(user,p)=>({status:'signedIn',user,busy:false,message:'',onlineConfirmed:!!p&&p.accountStatus==='active',role:{owner:user.id,status:p?'ready':'missing',profile:p,message:''}});
 const unknownRole=(user,msg)=>({...live(user,null),role:{owner:user.id,status:'unknown',profile:null,message:msg}});
 const guard=t=>t===epoch;
 async function clear(t){if(!guard(t))return; snapshot=null;await store(null);}
 async function resolveRole(user,t,op='get',fields={}){
  try{
   const reply=op==='get'?await timed(()=>profile().run('get')):await profile().run('enroll',fields);
   if(!guard(t))return false;
   let p;try{p=validateProfile(reply,user.id);}catch(_){throw Object.assign(Error('Invalid profile response'),{code:400,profileCode:'invalid_profile'});}
   if(p?.accountStatus==='active'){
    const next=encodeWorkspace(user,p);if(!next)throw Object.assign(Error('Invalid cache data'),{code:400});
    snapshot=next;let msg='';try{await store(next);}catch(_){msg='Account confirmed, but offline cache could not be saved.';}
    if(guard(t))emit({...live(user,p),message:msg});return !!guard(t);
   }
   await clear(t);if(guard(t))emit(live(user,p));return false;
  }catch(e){
   if(!guard(t))return false;
   if(temporaryFailure(e)&&snapshot?.user.id===user.id){emit(cached(snapshot));return false;}
   if(!temporaryFailure(e)){try{await clear(t);}catch(_){} }
   if(guard(t))emit(unknownRole(user,'Account type could not be confirmed. Retry online. ('+(typeof e?.profileCode==='string'&&/^[a-z_]{1,40}$/.test(e.profileCode)?e.profileCode:diagnostic(e))+')'));return false;
  }
 }
 async function finishSignOut(t){
  try{await auth().signOut();if(!guard(t))return false;await store(null);if(!guard(t))return false;pendingSignOut=false;emit(blank('signedOut','Signed out. Local safety settings are retained.'));return true;}
  catch(_){if(guard(t))emit(blank('signedOut','Signed out on this device. Connect to finish closing the server session.'));return false;}
 }
 async function check(t){
  if(pendingSignOut)return finishSignOut(t);
  let user;
  try{user=await timed(()=>auth().current());}
  catch(e){if(!guard(t))return false;if(temporaryFailure(e)&&snapshot){emit(cached(snapshot));return false;}if(!temporaryFailure(e)){try{await clear(t);}catch(_){}}if(guard(t))emit(blank('unknown','Account connection unavailable. ('+diagnostic(e)+')'));return false;}
  if(!guard(t))return false;
  if(!user){try{await clear(t);}catch(_){}if(guard(t))emit(blank('signedOut'));return false;}
  if(snapshot&&snapshot.user.id!==user.id){try{await clear(t);}catch(_){}if(!guard(t))return false;emit({...live(user,null),role:{owner:user.id,status:'checking',profile:null,message:''}});}
  return resolveRole(user,t);
 }
 function refresh(){
  if(booting||mutating)return Promise.resolve(false);if(refreshing)return refreshing;
  const t=++epoch;
  // Do not tear down a valid local workspace during background validation.
  if(snapshot&&state.user?.id===snapshot.user.id){
   // Preserve a confirmed driver workspace while foreground revalidation is in flight. Actual rejection still clears it.
   if(!(state.status==='signedIn'&&state.onlineConfirmed&&['driver','trusted_user','user'].includes(snapshot.profile.role)))emit(cached(snapshot,'Checking saved account in the background.'));
  }else if(state.status!=='signedOut')emit({...state,onlineConfirmed:false});
  const job=check(t).finally(()=>{if(refreshing===job)refreshing=null;});refreshing=job;return job;
 }
 async function start(){
  if(started)return;started=true;
  try{const record=decodeWorkspace(await storage.getItem(CACHE_KEY));if(record?.kind==='workspace'){snapshot=record;emit(cached(record));}else if(record?.kind==='signedOut'){pendingSignOut=true;emit(blank('signedOut','Connect to finish closing the server session.'));}}
  catch(_){emit(blank('unknown','Local account cache could not be read.'));}
  booting=false;return refresh();
 }
 async function run(kind,fields={}){
  if(kind==='refresh')return refresh();
  if(booting||mutating)return false;
  if(!['signOut','signIn','register','enroll'].includes(kind))return false;
  const name=String(fields.name||'').trim(),email=String(fields.email||'').trim(),password=fields.password||'';
  if(['signIn','register'].includes(kind)&&!validCredentials(email,password,name,kind==='register')){emit({...state,message:'Enter valid account details.'});return false;}
  if(kind==='enroll'&&(state.status!=='signedIn'||state.role.status!=='missing'||!validDetails(fields.role,String(fields.phone||''),String(fields.region||'')))){emit({...state,message:'Connect and confirm your account before registering.'});return false;}
  const t=++epoch;refreshing=null;mutating=true;
  try{
   if(kind==='signOut'){
    snapshot=null;pendingSignOut=true;emit({...blank('signedOut'),busy:true});
    try{await store({version:1,kind:'signedOut'});}catch(_){emit(blank('signedOut','Local sign-out could not be saved. Keep the app open and retry sign-out when storage is available.'));return false;}
    return await finishSignOut(t);
   }
   if(kind==='enroll'){const user=state.user;emit({...state,busy:true,onlineConfirmed:false,role:{...state.role,status:'checking'}});return await resolveRole(user,t,'enroll',fields);}
   emit({...blank(),busy:true});
   if(pendingSignOut){if(!await finishSignOut(t))return false;emit({...blank(),busy:true});}
   // A previous sign-out must be confirmed before a different account is opened.
   const api=auth();const existing=await timed(()=>api.current());
   if(existing)return await resolveRole(existing,t);
   if(kind==='register')await api.register(name,email,password);
   const user=await api.signIn(email,password);return await resolveRole(user,t);
  }catch(e){if(guard(t))emit(blank('unknown',(kind==='register'?'Registration not confirmed. Try signing in before registering again.':'Account operation not confirmed.')+' ('+diagnostic(e)+')'));return false;}
  finally{mutating=false;if(guard(t)&&state.busy)emit({...state,busy:false});}
 }
 return {getState:()=>state,hasPendingSignOut:()=>pendingSignOut,subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);},start,refresh,run};
}
