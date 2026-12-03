export const USER_TABS = [
  {id:'home',label:'Home',icon:'home'}, {id:'ride',label:'Ride',icon:'car'},
  {id:'sos',label:'Safe Now',icon:'shield'}, {id:'trips',label:'Trips',icon:'route'},
  {id:'profile',label:'Profile',icon:'user'},
];
export const DRIVER_TABS = [
  {id:'home',label:'Home',icon:'home'}, {id:'requests',label:'Requests',icon:'message'},
  {id:'sos',label:'Safe Now',icon:'shield'}, {id:'trips',label:'Trips',icon:'route'},
  {id:'profile',label:'Profile',icon:'user'},
];
export function workspaceTabs(mode) { return mode === 'driver' ? DRIVER_TABS : USER_TABS; }
// Workspace is a UI preference, NOT an authenticated role or permission.
export function resolveRoute(mode, next) {
  const workspace = next === 'ride' ? 'user' : mode === 'driver' ? 'driver' : 'user';
  return {mode:workspace,tab:workspaceTabs(workspace).some(t=>t.id===next)?next:'home'};
}
