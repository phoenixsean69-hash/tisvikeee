'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const {INITIAL_DRIVER_DEMO,reduceDriverDemo,demoInProgress}=vm.runInNewContext(read('src/features/driver/demo-state.js').replace(/\bexport\s+/g,'')+'\n({INITIAL_DRIVER_DEMO,reduceDriverDemo,demoInProgress})');
const edges={idle:{start:'incoming'},incoming:{accept:'pickup',decline:'declined'},pickup:{arrive:'arrived',cancel:'cancelled'},arrived:{collect:'active',cancel:'cancelled'},active:{complete:'completed'},declined:{start:'incoming'},cancelled:{start:'incoming'},completed:{start:'incoming'}};
for(const phase of Object.keys(edges))for(const event of ['start','accept','decline','arrive','collect','complete','cancel','reset','toString','__proto__','bad']){
 const old=Object.freeze({phase,completed:3});const next=reduceDriverDemo(old,event);
 if(event==='reset'){assert.equal(next.phase,'idle');assert.equal(next.completed,0);}
 else if(Object.hasOwn(edges[phase],event)){assert.equal(next.phase,edges[phase][event]);assert.equal(next.completed,3+(event==='complete'?1:0));}
 else assert.equal(next,old);
}
let s=INITIAL_DRIVER_DEMO;for(const e of ['start','accept','arrive','collect','complete'])s=reduceDriverDemo(s,e);assert.equal(s.completed,1);assert.equal(reduceDriverDemo(s,'complete'),s);assert(!demoInProgress(s.phase));assert(demoInProgress('arrived'));
const app=read('App.js'),screen=read('src/features/driver/DriverScreens.js');
for(const name of ['DriverDashboard','DriverRideFlow','DriverTripHistory'])assert(app.includes('<'+name+' '));
for(const title of ['Incoming ride request','Heading to pickup','Active journey','Passenger collected','Complete trip','DEMO RIDE - NOT LIVE','not live GPS'])assert(screen.includes(title),title);
assert(screen.includes('disabled value={false}'));assert(!/\b(fetch|TablesDB|Storage|Linking|sendDirectSms|placeDirectCall)\s*\(/.test(screen));
assert(app.includes('dispatch: dispatchEmergency'));assert(app.includes('visible={!!alarm}'));assert(app.includes('<AccountPanel c={c} account={mobileAccount}'));assert(!/\bsetMode\b|\bswitchWorkspace\b/.test(app));assert(app.includes('const mode = accountRoute(mobileAccount, mobileRole)'));
console.log('PASS: M03 demo state transitions (all states/actions), duplicate completion, screen wiring, offline isolation and safety anchors');
