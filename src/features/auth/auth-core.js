// Only Appwrite Account API is used. Never infer driver privileges from a session.
export function createAuthService(account, uniqueId) {
  async function current() {
    try {
      const u=await account.get();
      if(!u || typeof u.$id!=='string' || !u.$id || u.status===false) throw Error('Account not available');
      return {id:u.$id,name:String(u.name||''),email:String(u.email||''),emailVerified:u.emailVerification===true};
    } catch(e) {
      if(e?.code===401 && ['user_unauthorized','user_session_not_found','user_jwt_invalid'].includes(e.type)) return null;
      throw e;
    }
  }
  async function signIn(email,password) {
    await account.createEmailPasswordSession({email,password});
    const u=await current();
    if(!u) throw Error('Session could not be confirmed');
    return u;
  }
  async function register(name,email,password) {
    await account.create({userId:uniqueId(),name,email,password});
    // Keep account creation separate from session creation; avoids duplicate signup retries.
  }
  async function signOut() {
    try { await account.deleteSession({sessionId:'current'}); }
    catch(e) { if(!(e?.code===401 && ['user_unauthorized','user_session_not_found','user_jwt_invalid'].includes(e.type))) throw e; }
    if(await current()) throw Error('Session still active');
  }
  return {current,signIn,register,signOut};
}
export function validCredentials(email,password,name,registering) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length<=254 && typeof password==='string' && password.length>=8 && password.length<=256 && (!registering || (name.length>=2 && name.length<=128));
}
