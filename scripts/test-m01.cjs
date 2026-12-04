'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const {workspaceTabs,resolveRoute}=vm.runInNewContext(read('src/navigation/workspaces.js').replace(/\bexport\s+/g,'')+'\n({workspaceTabs,resolveRoute})');
for(const mode of ['user','driver']) {
 const tabs=workspaceTabs(mode); assert.equal(tabs.length,5); assert.equal(new Set(tabs.map(t=>t.id)).size,5); assert(tabs.some(t=>t.id==='sos')); assert(tabs.some(t=>t.id==='profile'));
 for(const t of tabs) {assert.equal(resolveRoute(mode,t.id).tab,t.id);assert.equal(resolveRoute(mode,t.id).mode,mode);}
}
assert.equal(resolveRoute('driver','ride').mode,'driver');assert.equal(resolveRoute('user','requests').tab,'home');assert.equal(resolveRoute('invalid','bad').tab,'home');
const app=read('App.js'), ui=read('src/components/UI.js'), screen=read('src/screens/Workspace.js');
assert(app.includes('const mode = accountRoute(mobileAccount, mobileRole)'));assert.match(app,/resolveRoute\(\s*mode\s*,\s*next\s*\)/);assert(app.includes('mode={mode}'));assert(app.includes('dispatch: dispatchEmergency'));assert(app.includes('visible={!!alarm}'));assert(ui.includes('workspaceTabs(mode).map'));assert(!screen.includes('Explore driver workspace'));assert(!screen.includes('Switch to general user'));
console.log('PASS: M01 role-specific tabs, route normalization, preview boundaries and shared safety source wiring');
