// Deterministic pure-JS tests. Do not confuse these with real phone validation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const file = path.join(__dirname, '..', 'src/services/motionDetector.js');
const source = fs.readFileSync(file, 'utf8').replace('export function createMotionDetector', 'function createMotionDetector');
const { createMotionDetector } = vm.runInNewContext(source + '\n({ createMotionDetector })');

function noMotion(d, start = 1000, end = 5000) {
  for (let t = start; t < end; t += 45) d.feed({ x: 0, y: 0, z: 1 }, t);
}
function simulateShake(d, amplitude = 0.42, start = 1000) {
  // Three short, reversible directional acceleration pulses. The phone does
  // not need to be dropped or strongly hit to reach these sample values.
  d.feed({ x: 0, y: 0, z: 1 }, start - 45);
  const pulses = [1, -1, 1];
  pulses.forEach((sign, i) => {
    const t = start + i * 440;
    d.feed({ x: 0, y: 0, z: 1 }, t - 70);
    d.feed({ x: amplitude * sign, y: 0, z: 1 }, t);
    d.feed({ x: amplitude * sign * 0.4, y: 0, z: 1 }, t + 45);
  });
}
let shakes = 0, falls = 0;
let d = createMotionDetector({ onShake: () => shakes++, onFall: () => falls++ });
noMotion(d);
assert.equal(shakes, 0); assert.equal(falls, 0);

// Gentle default should trigger without 2.25g impacts.
d = createMotionDetector({ onShake: () => shakes++, onFall: () => falls++ });
simulateShake(d, 0.42);
assert.equal(shakes, 1, 'Gentle triple shake should trigger once');

// Suppress retriggers even on repeated gesture immediately after first alarm.
simulateShake(d, 0.75, 3000);
assert.equal(shakes, 1, 'Cooldown should suppress repeated alerts');

// Walking-like motion and single bump must not set off an alarm.
d = createMotionDetector({ onShake: () => shakes++, onFall: () => falls++ });
for (let t = 1000; t < 5500; t += 45) {
  d.feed({ x: 0.12 * Math.sin(t / 140), y: 0.1, z: 1.03 }, t);
}
assert.equal(shakes, 1, 'Walking-like low-amplitude samples should not trigger');
d.feed({ x: 1.5, y: 0, z: 0.95 }, 7000);
assert.equal(shakes, 1, 'One abrupt bump should not trigger');

// Standard sensitivity should not fire on gentle motion.
d = createMotionDetector({ sensitivity: 'standard', onShake: () => shakes++, onFall: () => falls++ });
simulateShake(d, 0.42);
assert.equal(shakes, 1, 'Standard sensitivity ignores very gentle motion');
simulateShake(d, 1.2, 7000);
assert.equal(shakes, 2, 'Standard threshold still detects stronger shakes');

// Keep the separate experimental fall heuristic covered.
d = createMotionDetector({ onShake: () => shakes++, onFall: () => falls++ });
d.feed({ x: 0, y: 0, z: 1 }, 1000);
d.feed({ x: 0, y: 0, z: 0.2 }, 1200);
d.feed({ x: 0, y: 0, z: 0.2 }, 1360);
d.feed({ x: 0, y: 0, z: 3.3 }, 1500);
d.feed({ x: 0, y: 0, z: 1.0 }, 1800);
for (let t = 1950; t <= 5300; t += 100) d.feed({ x: 0, y: 0, z: 1.0 }, t);
assert.equal(falls, 1, 'Synthetic fall should trigger the fall heuristic');
console.log('PASS: stationary, gentle shake, standard shake, cooldown, walking, single bump, synthetic fall');

// v3.5: exercise the actual token gate and disabled-fall isolation.
let gate=0, gateHits=0;
const gated=createMotionDetector({shakeToken:()=>gate,onShake:()=>{gateHits++;gate=0;return true;}});
simulateShake(gated,0.42,1000);assert.equal(gateHits,0);
gate=11;simulateShake(gated,0.42,5000);assert.equal(gateHits,1);
simulateShake(gated,0.42,40000);assert.equal(gateHits,1);
let disabledFalls=0, afterFallShakes=0;
const noFall=createMotionDetector({fallEnabled:()=>false,onFall:()=>disabledFalls++,onShake:()=>afterFallShakes++});
noFall.feed({x:0,y:0,z:1},1000);noFall.feed({x:0,y:0,z:0.2},1200);noFall.feed({x:0,y:0,z:0.2},1360);noFall.feed({x:0,y:0,z:3.3},1500);noFall.feed({x:0,y:0,z:1},1800);
for(let t=1950;t<=5300;t+=100)noFall.feed({x:0,y:0,z:1},t);
assert.equal(disabledFalls,0);simulateShake(noFall,0.42,7000);assert.equal(afterFallShakes,1);
console.log('PASS: unarmed shake blocked, single-use token, disabled fall does not suppress shake');
