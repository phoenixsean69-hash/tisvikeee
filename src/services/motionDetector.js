/**
 * Foreground motion heuristic, NOT a medical fall detector.
 * The Expo accelerometer returns values in g. To recognize a light shake,
 * remove low-frequency gravity and detect separated, reversed directional
 * acceleration pulses rather than requiring >2 g total magnitude.
 *
 * A low threshold increases false positives (including walking and handling).
 * Never use this without explicit opt-in and a cancellable countdown.
 */
export function createMotionDetector({ onShake, onFall, sensitivity = 'gentle', shakeToken = () => 1, fallEnabled = () => true } = {}) {
  const gentle = sensitivity !== 'standard';
  const pulseThreshold = gentle ? 0.22 : 0.62; // g, high-pass acceleration
  const jerkThreshold = gentle ? 0.08 : 0.23; // g change since last sample
  let grav = null;
  let previous = null;
  let shakeCount = 0;
  let previousToken = 0;
  let shakeAxis = null;
  let shakeSign = 0;
  let firstShakeAt = 0;
  let lastShakeAt = 0;
  let lastG = 1;
  let phase = 'idle';
  let phaseAt = 0;
  let stillSince = 0;
  let lowSince = 0;
  let firedAt = -60000;

  function resetSequence() {
    shakeCount = 0;
    firstShakeAt = 0;
    lastShakeAt = 0;
    shakeAxis = null;
    shakeSign = 0;
  }
  function resetFall() {
    phase = 'idle'; phaseAt = 0; stillSince = 0; lowSince = 0;
  }
  function reset() {
    resetSequence(); resetFall(); grav = null; previous = null; lastG = 1;
  }
  function feed(sample, at = Date.now()) {
    const { x, y, z } = sample || {};
    if (![x, y, z].every(Number.isFinite)) return;
    const raw = [x, y, z];
    const g = Math.hypot(x, y, z);
    const gJerk = Math.abs(g - lastG);
    lastG = g;
    if (!grav) grav = [...raw];
    if (!previous) previous = [...raw];
    // 0.12 low pass follows gravity slowly; rapid oscillations remain visible.
    const alpha = 0.12;
    for (let k = 0; k < 3; k++) grav[k] += alpha * (raw[k] - grav[k]);
    const movement = raw.map((v, k) => v - grav[k]);
    const jerk = Math.hypot(...raw.map((v, k) => v - previous[k]));
    previous = [...raw];

    if (at - firedAt < 30000) return; // suppress repeated dispatch requests
    const token = shakeToken();
    if (token !== previousToken || !token) resetSequence();
    previousToken = token;
    if (firstShakeAt && at - firstShakeAt > (gentle ? 5000 : 4000)) resetSequence();

    // TISVIKE_FAST_GENTLE_SHAKE_V1: tolerate changes in dominant axis; still require reversal on initial axis.
    const axis = gentle && shakeCount ? shakeAxis : movement.reduce((best, v, k) => Math.abs(v) > Math.abs(movement[best]) ? k : best, 0);
    const displacement = Math.abs(movement[axis]);
    const sign = movement[axis] > 0 ? 1 : -1;
    const spacing = !lastShakeAt || at - lastShakeAt >= (gentle ? 180 : 245);
    if (token && spacing && displacement >= pulseThreshold && jerk >= jerkThreshold) {
      if (!shakeCount) {
        shakeCount = 1;
        shakeAxis = axis;
        shakeSign = sign;
        firstShakeAt = at;
        lastShakeAt = at;
      } else if (axis === shakeAxis && sign !== shakeSign) {
        shakeCount++;
        shakeSign = sign;
        lastShakeAt = at;
      }
      if (shakeCount >= 3) {
        resetSequence();
        if (onShake?.(token) !== false) { firedAt = at; resetFall(); return; }
      }
    }

    // Fall heuristic remains distinct from the lighter shake detector.
    // Sustained low g -> high impact -> 3 seconds of relative stillness.
    if (!fallEnabled()) { resetFall(); return; }
    if (phase === 'idle') {
      if (g < 0.4) {
        if (!lowSince) lowSince = at;
        if (at - lowSince >= 120) { phase = 'await-impact'; phaseAt = at; }
      } else lowSince = 0;
    } else if (phase === 'await-impact') {
      if (at - phaseAt > 1600) resetFall();
      else if (g > 2.7) { phase = 'await-still'; phaseAt = at; stillSince = 0; }
    } else if (phase === 'await-still') {
      if (at - phaseAt > 7000) resetFall();
      else if (g >= 0.83 && g <= 1.18 && gJerk < 0.16) {
        if (!stillSince) stillSince = at;
        if (at - stillSince >= 3000) {
          firedAt = at;
          resetSequence(); resetFall();
          onFall?.();
        }
      } else stillSince = 0;
    }
  }
  return { feed, reset };
}
