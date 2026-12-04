/**
 * Checks the finger classifier against synthetic hands.
 *
 * A small kinematic hand model generates MediaPipe-shaped world landmarks for
 * any fingering, with the things that make real tracking hard: a pressed and a
 * lifted finger differ by only ~10° of curl, every joint jitters, landmarks
 * carry millimetres of noise, the whole hand turns and moves between frames,
 * and the second calibration take sits slightly differently from the first.
 * The thumb is made identical in both states, as it is when the instrument
 * hides it, so the model should refuse to grade it.
 *
 * This tests the maths — calibration, held-out scoring, smoothing, grading —
 * not MediaPipe or a real camera.
 *
 * Run: node scripts/test-finger-model.mjs
 */
import assert from 'node:assert/strict';
import {
  buildCalibration,
  FingerTracker,
  FINGERS,
  POSE_STATES,
  requiredStates,
  unmeasuredFingers,
  emptyCalibration,
  learnFromPlay,
  gradedCount,
} from '../src/vision/fingerModel.ts';
import { FINGERINGS } from '../src/data/fingerings.ts';

// Deterministic RNG so a failure reproduces.
// SEED / JITTER (degrees) / NOISE (metres) override the defaults for sweeps.
let seed = Number(process.env.SEED ?? 12345);
const JITTER = Number(process.env.JITTER ?? 3);
const NOISE = Number(process.env.NOISE ?? 0.003);
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
const deg = (d) => (d * Math.PI) / 180;

// Curl at MCP / PIP / DIP in degrees for each state. "closed" is the pad on
// the hole; "open" is the same finger lifted about a centimetre.
const CURL = {
  closed: [32, 48, 22],
  open: [22, 38, 14],
  a: [8, 30, 12], // left index reaching up and over to the A key
};
const THUMB = [20, 25, 15]; // hidden behind the body: no visible difference

const FINGER_OF = { 1: 'T', 2: 'L1', 3: 'L2', 4: 'L3', 5: 'Lp' };
const RIGHT_OF = { 2: 'R1', 3: 'R2', 4: 'R3', 5: 'Rp' };
// Base knuckle x positions (m) and segment lengths for digits 1-5.
const KNUCKLE_X = [0.035, 0.03, 0.008, -0.012, -0.03];
const SEG = [
  [0.035, 0.032, 0.028],
  [0.045, 0.025, 0.02],
  [0.05, 0.028, 0.022],
  [0.047, 0.026, 0.021],
  [0.038, 0.02, 0.018],
];

/** Builds 21 landmarks for one hand given each finger's state. */
function hand(stateOf, bias, jitterDeg = JITTER, noiseM = NOISE) {
  const pts = [[0, 0, 0]];
  for (let d = 0; d < 5; d++) {
    const state = stateOf(d);
    const curl = d === 0 ? THUMB : CURL[state];
    const base = d === 0 ? [0.025, 0.02, 0.01] : [KNUCKLE_X[d], 0.085, 0];
    let p = base;
    let angle = 0;
    // The thumb's chain starts at the CMC, so it also contributes the base point.
    const chain = [base];
    for (let s = 0; s < 3; s++) {
      angle += deg(curl[s] + (bias[d]?.[s] ?? 0) + gauss() * jitterDeg);
      const L = SEG[d][s];
      p = [p[0], p[1] + L * Math.cos(angle), p[2] + L * Math.sin(angle)];
      chain.push(p);
    }
    pts.push(...chain);
  }
  // pts: wrist, then for each digit 4 points: matches MediaPipe ordering.
  // Global pose: random rotation about all axes, scale and translation.
  const ax = deg(gauss() * 12), ay = deg(gauss() * 12), az = deg(gauss() * 12);
  const k = 1 + gauss() * 0.05;
  const rot = (q) => {
    let [x, y, z] = q;
    [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
    [x, z] = [x * Math.cos(ay) + z * Math.sin(ay), -x * Math.sin(ay) + z * Math.cos(ay)];
    [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
    return [x * k + gauss() * noiseM, y * k + gauss() * noiseM, z * k + gauss() * noiseM];
  };
  const world = pts.map(rot);
  return { world, image: world.map(([x, y]) => [0.5 + x, 0.5 - y]) };
}

/** A two-hand frame for a finger→state map. */
function frame(states, bias = { L: {}, R: {} }) {
  return {
    L: hand((d) => (d === 0 ? 'open' : states[FINGER_OF[d + 1]]), bias.L),
    R: hand((d) => (d === 0 ? 'open' : states[RIGHT_OF[d + 1]] ?? 'open'), bias.R),
  };
}

/** A per-take bias: how the hands happen to sit this time. */
const takeBias = () => {
  const b = () => Object.fromEntries([0, 1, 2, 3, 4].map((d) => [d, [gauss() * 2, gauss() * 2, gauss() * 2]]));
  return { L: b(), R: b() };
};

// ---- calibrate: two takes of each pose, 25 frames each ----
const samples = [];
for (const round of [1, 2]) {
  for (const pose of ['open', 'closed', 'a']) {
    const bias = takeBias();
    for (let i = 0; i < 25; i++) samples.push({ pose, round, frame: frame(POSE_STATES[pose], bias) });
  }
}
const cal = buildCalibration(samples);

console.log('finger  held-out  separation  graded');
for (const f of FINGERS) {
  const m = cal.fingers[f];
  console.log(
    f.padEnd(6),
    (m.heldOutAccuracy === null ? '—' : (m.heldOutAccuracy * 100).toFixed(0) + '%').padStart(8),
    m.separation.toFixed(1).padStart(11),
    m.reliable ? '   yes' : '   no'
  );
}
assert.equal('T' in cal.fingers, false, 'the hidden thumb is excluded from the camera model');
for (const f of FINGERS.filter((f) => f !== 'T')) {
  assert.ok(cal.fingers[f].reliable, `${f} should be graded`);
}

// ---- live: every note, played right and with each single finger wrong ----
const FRAMES = 30;
const SETTLE = 4; // smoothing needs a few frames after the hands change
let rightTotal = 0, rightMatched = 0;
let wrongTotal = 0, wrongCaught = 0, wrongNamed = 0;
// Practice re-checks on every pitch reading, so what the player feels is how
// long a correct fingering takes to be accepted, not the per-frame rate.
const FPS = 30;
const acceptDelays = [];
const falseRejectsBy = {};

for (const fing of FINGERINGS) {
  const need = requiredStates(fing.keys);
  const tracker = new FingerTracker(cal);
  const bias = takeBias();
  let firstMatch = null;
  for (let i = 0; i < FRAMES; i++) {
    const r = tracker.read(frame(need, bias), fing.keys);
    if (r.overall === 'match' && firstMatch === null) firstMatch = i;
    if (i < SETTLE) continue;
    rightTotal++;
    if (r.overall === 'match') rightMatched++;
    for (const f of r.wrong) falseRejectsBy[f] = (falseRejectsBy[f] ?? 0) + 1;
  }
  acceptDelays.push(firstMatch === null ? Infinity : (firstMatch + 1) / FPS);

  for (const f of FINGERS.filter((f) => f !== 'T')) {
    if(unmeasuredFingers(fing.keys)[f])continue;
    // Flip one finger. For L1 on A, "wrong" means the hole covered instead.
    const flipped = { ...need, [f]: need[f] === 'closed' ? 'open' : 'closed' };
    // Low E/F accept either little finger; moving the pinky to the other
    // side is still right, so skip that case here.
    const pinkyAlt = (f === 'Lp' || f === 'Rp') && fing.keys.some((k) => /^[LR]p[EF]$/.test(k));
    if (pinkyAlt) continue;
    const t = new FingerTracker(cal);
    for (let i = 0; i < FRAMES; i++) {
      const r = t.read(frame(flipped, bias), fing.keys);
      if (i < SETTLE) continue;
      wrongTotal++;
      if (r.overall === 'mismatch') wrongCaught++;
      if (r.wrong.includes(f)) wrongNamed++;
    }
  }
}

// ---- side keys: the finger works a key, and can look like it is down ----
// The real hand for E♭4 / B♭5 has the right index bent onto the side key, and
// for throat B♭ the thumb rolled onto the register key. Model the worst case,
// where both read as "closed", and check correct playing is still accepted.
let sideTotal = 0, sideMatched = 0;
for (const fing of FINGERINGS) {
  const bent = unmeasuredFingers(fing.keys);
  if (!Object.keys(bent).length) continue;
  const need = requiredStates(fing.keys);
  const pose = { ...need };
  for (const f of Object.keys(bent)) pose[f] = 'closed';
  const tracker = new FingerTracker(cal);
  const bias = takeBias();
  for (let i = 0; i < FRAMES; i++) {
    const r = tracker.read(frame(pose, bias), fing.keys);
    if (i < SETTLE) continue;
    sideTotal++;
    if (r.overall === 'match') sideMatched++;
  }
}

const pct = (a, b) => ((100 * a) / b).toFixed(1) + '%';
console.log();
console.log(`correct fingering accepted:  ${pct(rightMatched, rightTotal)} of ${rightTotal} frames`);
console.log(`one-finger mistakes caught:  ${pct(wrongCaught, wrongTotal)} of ${wrongTotal} frames`);
console.log(`…and the right finger named: ${pct(wrongNamed, wrongTotal)}`);
const within = (s) => acceptDelays.filter((d) => d <= s).length;
console.log(
  `correct notes accepted within 0.3s / 1s: ${within(0.3)}/${acceptDelays.length} / ${within(1)}/${acceptDelays.length}`
);
console.log('false rejects by finger:', JSON.stringify(falseRejectsBy));

console.log(`side-key notes accepted:      ${pct(sideMatched, sideTotal)} of ${sideTotal} frames`);
assert.ok(sideTotal > 0, 'the side-key case should be exercised');
assert.ok(sideMatched / sideTotal >= 0.85, 'a finger bent onto a side key must not fail a correct note');

assert.equal(within(1), acceptDelays.length, 'every correct fingering should be accepted within a second');
assert.ok(rightMatched / rightTotal >= 0.85, 'correct fingerings should rarely flicker to wrong');
assert.ok(wrongCaught / wrongTotal >= 0.95, 'single wrong fingers should be caught');
assert.ok(wrongNamed / wrongTotal >= 0.95, 'and attributed to the right finger');
// ---- learning from play ----
/** Correct-note acceptance and single-mistake catch rate for a calibration. */
function evaluate(c, bias) {
  let ok = 0, okN = 0, caught = 0, caughtN = 0;
  for (const fing of FINGERINGS) {
    const need = requiredStates(fing.keys);
    const t = new FingerTracker(c);
    for (let i = 0; i < FRAMES; i++) {
      const r = t.read(frame(need, bias()), fing.keys);
      if (i >= SETTLE) { okN++; if (r.overall === 'match') ok++; }
    }
    for (const f of FINGERS.filter((f) => f !== 'T' && c.fingers[f].reliable)) {
      if ((f === 'Lp' || f === 'Rp') && fing.keys.some((k) => /^[LR]p[EF]$/.test(k))) continue;
      if (unmeasuredFingers(fing.keys)[f]) continue;
      const flipped = { ...need, [f]: need[f] === 'closed' ? 'open' : 'closed' };
      const t2 = new FingerTracker(c);
      for (let i = 0; i < FRAMES; i++) {
        const r = t2.read(frame(flipped, bias()), fing.keys);
        if (i >= SETTLE) { caughtN++; if (r.overall === 'mismatch') caught++; }
      }
    }
  }
  return { accept: ok / okN, catch: caughtN ? caught / caughtN : 0 };
}

/** Plays every note `times` times, learning from 8 frames of each, as practice would. */
function play(c, times, bias) {
  for (let k = 0; k < times; k++) {
    for (const fing of FINGERINGS) {
      const need = requiredStates(fing.keys);
      const frames = Array.from({ length: 8 }, () => frame(need, bias()));
      c = learnFromPlay(c, frames, fing.keys);
    }
  }
  return c;
}

// From nothing: no calibration, just playing.
const sitting = takeBias();
let learnt = emptyCalibration();
assert.equal(gradedCount(learnt), 0);
learnt = play(learnt, 3, () => sitting);
const fromScratch = evaluate(learnt, () => sitting);
console.log(`\nlearned from play only:      ${gradedCount(learnt)}/8 fingers graded, accepts ${pct(fromScratch.accept, 1)}, catches ${pct(fromScratch.catch, 1)}`);
assert.equal('T' in learnt.fingers, false, 'learning must not add a hidden thumb');
assert.equal(gradedCount(learnt), 8, 'every visible finger should be learned from play');
assert.ok(fromScratch.accept >= 0.85 && fromScratch.catch >= 0.95, 'a camera learned from play should grade like a calibrated one');

// Drift: the camera is moved after calibrating, so every finger reads more curled.
const moved = () => {
  const b = takeBias();
  for (const h of ['L', 'R']) for (const d of [1, 2, 3, 4]) b[h][d] = b[h][d].map((v, i) => v + [6, 6, 3][i]);
  return b;
};
const shifted = moved();
const before = evaluate(cal, () => shifted);
const adapted = play(cal, 3, () => shifted);
const after = evaluate(adapted, () => shifted);
console.log(`camera moved, before/after:  accepts ${pct(before.accept, 1)} → ${pct(after.accept, 1)}, catches ${pct(before.catch, 1)} → ${pct(after.catch, 1)}`);
assert.ok(before.accept < 0.85, 'the drift case should actually hurt before learning');
assert.ok(after.accept >= 0.85 && after.catch >= 0.95, 'learning from play should recover from a moved camera');

console.log('\nall checks passed');
