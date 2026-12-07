export function validateProfileReply(reply,id) {
 if(!reply||reply.ok!==true||!Object.hasOwn(reply,'profile'))throw Error('Profile service unavailable');
 const p=reply.profile;
 if(p===null)return null;
 if(!p||p.id!==id||!['user','driver'].includes(p.role)||!['active','suspended'].includes(p.accountStatus))throw Error('Invalid profile response');
 return {id:p.id,role:p.role,accountStatus:p.accountStatus};
}
export function accountRoute(account,roleState) {
 const routeReady=(account?.status==='signedIn'&&roleState?.status==='ready')||(account?.status==='cached'&&roleState?.status==='cached'&&account.onlineConfirmed===false);
 if(!routeReady||!account.user?.id||roleState?.owner!==account.user.id||roleState.profile?.id!==account.user.id||roleState.profile.accountStatus!=='active')return 'guest';
 return roleState.profile.role==='driver'?'driver':roleState.profile.role==='user'?'user':'guest';
}
export function validDetails(role,phone,region){return ['user','driver'].includes(role)&&/^\+263[0-9]{9}$/.test(phone.trim().replace(/[ ()-]/g,''))&&region.trim().length<=100&&(role!=='driver'||region.trim().length>=2);}
