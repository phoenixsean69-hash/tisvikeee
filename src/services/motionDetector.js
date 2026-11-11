/**
 * Prototype threshold detector. Accelerometer reports acceleration in g.
 * It cannot determine medical injury or reliably distinguish a fall from dropping a phone.
 * Pure JS so its state transitions can be tested without a device.
 */
export function createMotionDetector({ onShake, onFall } = {}) {
  let shakeCount = 0;
  let lastShakeAt = 0;
  let firstShakeAt = 0;
  let lastG = 1;
  let phase = 'idle';
  let phaseAt = 0;
  let stillSince = 0;
  let firedAt = -60000;
  let lowSince = 0;
  function reset() {
    shakeCount = 0; lastShakeAt = 0; firstShakeAt = 0; lastG = 1;
    phase = 'idle'; phaseAt = 0; stillSince = 0; lowSince = 0;
  }
  function feed(sample, at = Date.now()) {
    const { x, y, z } = sample || {};
    if (![x, y, z].every(Number.isFinite)) return;
    const g = Math.sqrt(x * x + y * y + z * z);
    const jerk = Math.abs(g - lastG);
    lastG = g;
    if (at - firedAt < 60000) return;

    // Three separated high-energy changes within four seconds.
    if (g > 2.25 && jerk > 0.85 && (lastShakeAt === 0 || at - lastShakeAt >= 450)) {
      if (at - firstShakeAt > 4000 || !firstShakeAt) { shakeCount = 0; firstShakeAt = at; }
      shakeCount += 1;
      lastShakeAt = at;
      if (shakeCount >= 3) {
        firedAt = at; reset(); onShake?.(); return;
      }
    }
    if (firstShakeAt && at - firstShakeAt > 4000) { shakeCount = 0; firstShakeAt = 0; }

    if (phase === 'idle') {
      if (g < 0.4) {
        if (!lowSince) lowSince = at;
        if (at - lowSince >= 120) { phase = 'await-impact'; phaseAt = at; }
      } else lowSince = 0;
    } else if (phase === 'await-impact') {
      if (at - phaseAt > 1600) { phase = 'idle'; lowSince = 0; }
      else if (g > 2.7) { phase = 'await-still'; phaseAt = at; stillSince = 0; }
    } else if (phase === 'await-still') {
      if (at - phaseAt > 7000) { phase = 'idle'; lowSince = 0; }
      else if (g >= 0.83 && g <= 1.18 && jerk < 0.16) {
        if (!stillSince) stillSince = at;
        if (at - stillSince >= 3000) {
          firedAt = at; reset(); onFall?.();
        }
      } else stillSince = 0;
    }
  }
  return { feed, reset };
}
