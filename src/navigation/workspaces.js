export const USER_TABS = [
  {id:'home',label:'Home',icon:'home'}, {id:'ride',label:'Ride',icon:'car'},
  {id:'sos',label:'Safe Now',icon:'shield'}, {id:'trips',label:'Trips',icon:'route'},
  {id:'profile',label:'Profile',icon:'user'},
];
export const DRIVER_TABS = [
  {id:'home',label:'Home',icon:'home'}, {id:'requests',label:'Requests',icon:'message'}, {id:'earnings',label:'Earnings',icon:'info'},
  {id:'sos',label:'Safe Now',icon:'shield'}, {id:'trips',label:'Trips',icon:'route'},
  {id:'profile',label:'Profile',icon:'user'},
];
export const GUEST_TABS=[{id:'home',label:'Sign in',icon:'user'},{id:'sos',label:'Safe Now',icon:'shield'},{id:'profile',label:'Safety settings',icon:'lock'}];
export function workspaceTabs(mode) { return mode==='driver'?DRIVER_TABS:mode==='user'?USER_TABS:GUEST_TABS; }
export function visibleWorkspaceTab(mode,tab,safetyAccess){
 if(mode==='guest'&&!safetyAccess&&tab!=='sos')return 'home';
 return resolveRoute(mode,tab).tab;
}
// Workspace is a UI preference, NOT an authenticated role or permission.
export function resolveRoute(mode, next) {
  const workspace=mode==='driver'?'driver':mode==='user'?'user':'guest';
  // Personal trusted-contact rides remain accessible without changing account role.
  return {mode:workspace,tab:workspaceTabs(workspace).some(t=>t.id===next)?next:'home'};
}
