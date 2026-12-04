// Only Appwrite Account API is used. Never infer driver privileges from a session.
// A guest account.get() can return general_unauthorized_scope instead of user_unauthorized.
export function isMissingSession(e) {
  if(e?.code!==401)return false;
  if(['user_unauthorized','user_session_not_found','user_jwt_invalid'].includes(e.type))return true;
  const msg=typeof e.message==='string'?e.message:'';
  return e.type==='general_unauthorized_scope' && /role:\s*guests?\b/i.test(msg) && /missing scopes?\b/i.test(msg) && /\baccount\b/i.test(msg);
}
// Only allowlisted error identifiers and numeric codes; never log server response, email or tokens.
export function authDiagnostic(e) {
  const code=Number.isInteger(e?.code)&&e.code>=100&&e.code<=599?String(e.code):'no HTTP status';
  const type=typeof e?.type==='string'&&/^(?:general|user|project|platform|execution|function|row|service|server)_[a-z_]{1,64}$/.test(e.type)?e.type:'unknown_error';
  return code+' / '+type;
}
export function createAuthService(account, uniqueId) {
  async function current() {
    try {
      const u=await account.get();
      if(!u || typeof u.$id!=='string' || !u.$id || u.status===false) throw Object.assign(Error('Account not available'),{code:403});
      return {id:u.$id,name:String(u.name||''),email:String(u.email||''),emailVerified:u.emailVerification===true};
    } catch(e) {
      if(isMissingSession(e)) return null;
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
    catch(e) { if(!(isMissingSession(e))) throw e; }
    if(await current()) throw Error('Session still active');
  }
  return {current,signIn,register,signOut};
}
export function validCredentials(email,password,name,registering) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length<=254 && typeof password==='string' && password.length>=8 && password.length<=256 && (!registering || (name.length>=2 && name.length<=128));
}
