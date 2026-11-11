// Pure motion state-machine tests (Expo modules and Android device not required).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const file = require('node:path').join(__dirname, '..', 'src/services/motionDetector.js');
const source = fs.readFileSync(file, 'utf8').replace('export function createMotionDetector', 'function createMotionDetector');
const mod = vm.runInNewContext(source + '\n({ createMotionDetector })');
const { createMotionDetector } = mod;
let shakes = 0, falls = 0;
let d = createMotionDetector({ onShake: () => shakes++, onFall: () => falls++ });
for (let t = 1000; t < 6000; t += 70) d.feed({x:0,y:0,z:1},t);
assert.equal(shakes,0); assert.equal(falls,0);
d = createMotionDetector({onShake:()=>shakes++,onFall:()=>falls++});
for (let t of [1000,1600,2300]) {d.feed({x:0,y:0,z:1},t-70);d.feed({x:2.8,y:0,z:0},t)}
assert.equal(shakes,1,'Triple shake should trigger once');
for (let t of [3000,3700,4500]) d.feed({x:2.8,y:0,z:0},t);
assert.equal(shakes,1,'Cooldown should suppress repeated shake triggers');
d = createMotionDetector({onShake:()=>shakes++,onFall:()=>falls++});
d.feed({x:0,y:0,z:1},1000);
d.feed({x:0,y:0,z:0.2},1200);
d.feed({x:0,y:0,z:0.2},1360); // sustained freefall
d.feed({x:0,y:0,z:3.3},1500); // impact
d.feed({x:0,y:0,z:1.0},1800);
for(let t=1950;t<=5300;t+=100)d.feed({x:0,y:0,z:1.0},t);
assert.equal(falls,1,'Fall heuristic should trigger on synthetic freefall-impact-stillness');
console.log('PASS: no-motion, triple-shake, suppression, synthetic-fall tests');
