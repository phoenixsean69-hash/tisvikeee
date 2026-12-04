'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const {createAuthService,validCredentials}=vm.runInNewContext(read('src/features/auth/auth-core.js').replace(/\bexport\s+/g,'')+'\n({createAuthService,validCredentials})');
(async()=>{
 let user=null,created=false,session=false; const missing=Object.assign(Error('guest'),{code:401,type:'user_unauthorized'});
 const api=createAuthService({get:async()=>{if(!session)throw missing;return user;},create:async o=>{assert.equal(o.userId,'unique');created=true;user={$id:'u1',name:o.name,email:o.email,emailVerification:false,labels:['driver']};},createEmailPasswordSession:async o=>{assert.equal(o.email,'test@example.com');session=true;},deleteSession:async o=>{assert.equal(o.sessionId,'current');session=false;}},()=> 'unique');
 assert.equal(await api.current(),null);await api.register('Test','test@example.com','test-only-password');assert(created);assert.equal(await api.current(),null);const u=await api.signIn('test@example.com','test-only-password');assert.equal(u.id,'u1');assert.equal(u.emailVerified,false);assert(!('role' in u)&&!('labels' in u));await api.signOut();assert.equal(await api.current(),null);
 await assert.rejects(createAuthService({get:async()=>{throw Error('offline');}},()=> 'x').current(),/offline/);
 for(const message of ['User (role: guests) missing scope (account)','User (role: guests) missing scopes (["account"])']) {
  const guest=Object.assign(Error(message),{code:401,type:'general_unauthorized_scope'});
  const svc=createAuthService({get:async()=>{throw guest;},deleteSession:async()=>{throw guest;}},()=> 'x');
  assert.equal(await svc.current(),null);await svc.signOut();
 }
 for(const [code,type,message] of [[401,'general_unauthorized_scope','User (role: users) missing scope (account)'],[401,'general_unauthorized_scope','User (role: guests) missing scope (storage)'],[403,'general_unauthorized_scope','User (role: guests) missing scope (account)'],[503,'general_server_error','Unavailable']]) {
  const error=Object.assign(Error(message),{code,type});
  await assert.rejects(createAuthService({get:async()=>{throw error;}},()=> 'x').current());
 }
 assert(validCredentials('test@example.com','12345678','Test',true));assert(!validCredentials('test','12345678','Test',true));assert(!validCredentials('test@example.com','123','Test',false));assert(!validCredentials('test@example.com','12345678','',true));
 const app=read('App.js'),conf=read('src/config/appwrite.js'),hook=read('src/features/auth/useMobileAccount.js'),panel=read('src/screens/AccountPanel.js');
 assert.match(app,/const mobileAccount\s*=\s*useMobileAccount\(\)/);assert(app.includes('dispatch: dispatchEmergency'));assert(app.includes('visible={!!alarm}'));assert(app.includes('<AccountPanel c={c} account={mobileAccount}'));assert.match(app,/resolveRoute\(\s*mode\s*,\s*next\s*\)/);
 assert(conf.includes('.setProject(\'tisvike\')'));assert(!/TablesDB|Storage|setKey\(/.test(conf));assert(hook.includes('createWorkspaceController'));assert(panel.includes('secureTextEntry={secret}'));assert(panel.includes('Your account details. Driver verification is separate.'));
 console.log('PASS: M02 account API mock lifecycle, guest/offline distinction, no role inference, shared safety source wiring');
})().catch(e=>{console.error(e);process.exitCode=1;});
