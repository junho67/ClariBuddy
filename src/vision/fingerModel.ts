import type { KeyId } from '../data/fingerings';

/**
 * Reads which clarinet keys a player is pressing from MediaPipe hand
 * landmarks.
 *
 * Why calibration rather than fixed thresholds: the camera only sees the
 * hands, not the tone holes, and whether a finger is "down" shows up as a
 * small change in finger shape (a few degrees of curl, a centimetre of lift)
 * whose size depends on the player's hands, the instrument and where the
 * camera sits. So the player shows the camera each finger down and up a couple
 * of times, and each finger gets its own little classifier fit to those
 * frames. Fingers the camera cannot tell apart are reported as such and left
 * out of grading instead of being guessed.
 */

/** 3D point. MediaPipe world landmarks are metres around the hand's centre. */
export type Vec3 = [number, number, number];

/** One hand as the camera page reports it: 21 world and 21 image landmarks. */
export interface HandFrame {
  world: Vec3[];
  /** Normalised image coordinates (0-1), used only for overlay and layout. */
  image: [number, number][];
}

/** The player's hands, already sorted by the page: left is the upper hand. */
export interface FramePair {
  L: HandFrame | null;
  R: HandFrame | null;
}

/**
 * What the camera can actually tell apart. The two little fingers each cover
 * a cluster of four keys; from the front all the camera can see is whether the
 * finger is down on one of them, not which one.
 */
export type Finger = 'T' | 'L1' | 'L2' | 'L3' | 'Lp' | 'R1' | 'R2' | 'R3' | 'Rp';

export const FINGERS: Finger[] = ['T', 'L1', 'L2', 'L3', 'Lp', 'R1', 'R2', 'R3', 'Rp'];

/** `a` is the left index rolled up onto the throat A key. */
export type FingerState = 'open' | 'closed' | 'a';

/** The calibration poses. Each one fixes the state of every finger. */
export type Pose = 'open' | 'closed' | 'a';

export const POSE_STATES: Record<Pose, Record<Finger, FingerState>> = {
  // Written G4: every finger hovering just off its hole.
  open: { T: 'open', L1: 'open', L2: 'open', L3: 'open', Lp: 'open', R1: 'open', R2: 'open', R3: 'open', Rp: 'open' },
  // Every hole covered and both little fingers down on a key.
  closed: { T: 'closed', L1: 'closed', L2: 'closed', L3: 'closed', Lp: 'closed', R1: 'closed', R2: 'closed', R3: 'closed', Rp: 'closed' },
  // Written A4: only the throat A key, everything else off.
  a: { T: 'open', L1: 'a', L2: 'open', L3: 'open', Lp: 'open', R1: 'open', R2: 'open', R3: 'open', Rp: 'open' },
};

/** Which hand and which landmarks (base → tip) each finger is read from. */
const FINGER_JOINTS: Record<Finger, { hand: 'L' | 'R'; joints: [number, number, number, number] }> = {
  T: { hand: 'L', joints: [1, 2, 3, 4] },
  L1: { hand: 'L', joints: [5, 6, 7, 8] },
  L2: { hand: 'L', joints: [9, 10, 11, 12] },
  L3: { hand: 'L', joints: [13, 14, 15, 16] },
  Lp: { hand: 'L', joints: [17, 18, 19, 20] },
  R1: { hand: 'R', joints: [5, 6, 7, 8] },
  R2: { hand: 'R', joints: [9, 10, 11, 12] },
  R3: { hand: 'R', joints: [13, 14, 15, 16] },
  Rp: { hand: 'R', joints: [17, 18, 19, 20] },
};

export function fingerHand(f: Finger): 'L' | 'R' {
  return FINGER_JOINTS[f].hand;
}

// ---------------------------------------------------------------------------
// Features
// ---------------------------------------------------------------------------

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.sqrt(dot(a, a));
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => scale(a, 1 / Math.max(1e-9, len(a)));

/** Angle at `b` in the chain a-b-c, 0 when straight. */
function bend(a: Vec3, b: Vec3, c: Vec3): number {
  const u = unit(sub(b, a));
  const v = unit(sub(c, b));
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v))));
}

/**
 * A frame fixed to the back of the hand, so moving or turning the whole hand
 * (or the camera) leaves the features alone and only finger motion remains.
 * Positions are divided by the wrist→middle-knuckle length so hand size and
 * distance from the camera drop out as well.
 */
function handBasis(w: Vec3[]) {
  const origin = w[0];
  const across = unit(sub(w[5], w[17]));
  const upRaw = sub(w[9], w[0]);
  const up = unit(sub(upRaw, scale(across, dot(upRaw, across))));
  const out = cross(across, up);
  const size = Math.max(1e-6, len(upRaw));
  return (p: Vec3): Vec3 => {
    const d = sub(p, origin);
    return [dot(d, across) / size, dot(d, up) / size, dot(d, out) / size];
  };
}

/**
 * Per-finger feature vector: the three outer joints in hand space (9 values)
 * and the two bends that change most when a finger lifts (2 values).
 */
export function fingerFeatures(hand: HandFrame, finger: Finger): number[] {
  const w = hand.world;
  const toLocal = handBasis(w);
  const [j0, j1, j2, j3] = FINGER_JOINTS[finger].joints;
  const p1 = toLocal(w[j1]);
  const p2 = toLocal(w[j2]);
  const p3 = toLocal(w[j3]);
  return [
    ...p1,
    ...p2,
    ...p3,
    bend(w[j0], w[j1], w[j2]),
    bend(w[j1], w[j2], w[j3]),
  ];
}

/** Minimum spread per feature: positions (hand-length units), then radians. */
const STD_FLOOR = [0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.035, 0.035];

// ---------------------------------------------------------------------------
// Calibration
// ---------------------------------------------------------------------------

/** One recorded calibration frame. `round` lets accuracy be checked across retakes. */
export interface Sample {
  pose: Pose;
  round: number;
  frame: FramePair;
}

/**
 * Linear discriminant per finger: one mean per state and a covariance shared
 * by all of them. The eleven features move together (a curling finger shifts
 * every joint at once), and a shared full covariance is what lets the model
 * weigh that correlated motion once instead of eleven times.
 */
export interface FingerModel {
  /** Only the states that were recorded for this finger. */
  means: Partial<Record<FingerState, number[]>>;
  /** Inverse of the pooled covariance. */
  precision: number[][];
  /**
   * Share of held-out calibration windows this finger got right, training on
   * one take and testing on the other. null if there was nothing to test on.
   */
  heldOutAccuracy: number | null;
  /** Mahalanobis distance between the open and closed means. */
  separation: number;
  /** Whether the finger is trusted enough to be graded. */
  reliable: boolean;
}

export interface Calibration {
  version: 2;
  createdAt: string;
  fingers: Record<Finger, FingerModel>;
}

/**
 * Grading needs the held-out takes to come out at least this right. This is
 * the real test: it is measured on a separate take of the pose.
 */
const MIN_HELD_OUT = 0.9;
/**
 * Single-frame distance between the open and closed means. A sanity floor
 * only — decisions are made on smoothed frames, so far less than the 3+ a
 * single frame would need is fine as long as the held-out takes pass.
 */
const MIN_SEPARATION = 1.5;
/** With only one take there is nothing held out, so ask for a clear gap. */
const MIN_SEPARATION_ONE_TAKE = 3;
/** Fewer frames than this for a state and that state is not modelled. */
const MIN_FRAMES = 8;
/** Pull the covariance this far towards its diagonal; tames small samples. */
const SHRINK = 0.2;
/**
 * Frames averaged per decision when scoring held-out takes. Live readings are
 * smoothed over about the same span (see FEATURE_SMOOTHING), so this is the
 * accuracy the player will actually get, not a single-frame figure.
 */
const WINDOW = 7;

type Row = { state: FingerState; round: number; x: number[] };

function invert(m: number[][]): number[][] {
  const n = m.length;
  const a = m.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c];
    for (let j = 0; j < 2 * n; j++) a[c][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c];
      if (f !== 0) for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row) => row.slice(n));
}

function mahalanobis2(d: number[], precision: number[][]): number {
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let t = 0;
    for (let j = 0; j < d.length; j++) t += precision[i][j] * d[j];
    s += d[i] * t;
  }
  return s;
}

function fit(rows: Row[]): Pick<FingerModel, 'means' | 'precision'> | null {
  const means: Partial<Record<FingerState, number[]>> = {};
  const groups: [FingerState, number[][]][] = [];
  for (const state of ['open', 'closed', 'a'] as FingerState[]) {
    const xs = rows.filter((r) => r.state === state).map((r) => r.x);
    if (xs.length < MIN_FRAMES) continue;
    const mean = xs[0].map((_, i) => xs.reduce((s, x) => s + x[i], 0) / xs.length);
    means[state] = mean;
    groups.push([state, xs]);
  }
  if (!means.open || !means.closed) return null;

  const dims = means.open.length;
  const cov = Array.from({ length: dims }, () => new Array(dims).fill(0));
  let n = 0;
  for (const [state, xs] of groups) {
    const mu = means[state]!;
    for (const x of xs) {
      for (let i = 0; i < dims; i++)
        for (let j = 0; j < dims; j++) cov[i][j] += (x[i] - mu[i]) * (x[j] - mu[j]);
      n++;
    }
  }
  const dof = Math.max(1, n - groups.length);
  for (let i = 0; i < dims; i++) {
    for (let j = 0; j < dims; j++) cov[i][j] = (cov[i][j] / dof) * (i === j ? 1 : 1 - SHRINK);
    cov[i][i] += (STD_FLOOR[i] ?? 0.01) ** 2;
  }
  return { means, precision: invert(cov) };
}

function classify(x: number[], model: Pick<FingerModel, 'means' | 'precision'>) {
  const lls: [FingerState, number][] = [];
  let best: FingerState = 'open';
  let bestLL = -Infinity;
  for (const [state, mu] of Object.entries(model.means) as [FingerState, number[]][]) {
    const ll = -0.5 * mahalanobis2(x.map((v, i) => v - mu[i]), model.precision);
    lls.push([state, ll]);
    if (ll > bestLL) {
      bestLL = ll;
      best = state;
    }
  }
  // Softmax for a confidence the UI and the hysteresis can use.
  const probs: Partial<Record<FingerState, number>> = {};
  let z = 0;
  for (const [, ll] of lls) z += Math.exp(ll - bestLL);
  for (const [state, ll] of lls) probs[state] = Math.exp(ll - bestLL) / z;
  return { state: best, probs };
}

function rowsFor(samples: Sample[], finger: Finger): Row[] {
  const out: Row[] = [];
  for (const s of samples) {
    const hand = s.frame[fingerHand(finger)];
    if (!hand) continue;
    out.push({ state: POSE_STATES[s.pose][finger], round: s.round, x: fingerFeatures(hand, finger) });
  }
  return out;
}

/** Consecutive frames of one hold, averaged WINDOW at a time. */
function windows(rows: Row[]): Row[] {
  const out: Row[] = [];
  for (let i = 0; i + WINDOW <= rows.length; i++) {
    const slice = rows.slice(i, i + WINDOW);
    if (slice.some((r) => r.state !== slice[0].state || r.round !== slice[0].round)) continue;
    const x = slice[0].x.map((_, d) => slice.reduce((s, r) => s + r.x[d], 0) / WINDOW);
    out.push({ ...slice[0], x });
  }
  return out;
}

export function buildCalibration(samples: Sample[]): Calibration {
  const fingers = {} as Record<Finger, FingerModel>;
  for (const finger of FINGERS) {
    const rows = rowsFor(samples, finger);
    const model = fit(rows);
    if (!model) {
      fingers[finger] = { means: {}, precision: [], heldOutAccuracy: null, separation: 0, reliable: false };
      continue;
    }

    // Train on one take, test on the other, both ways round. Frames within a
    // single hold are near-duplicates, so testing on them would flatter the
    // model; a second take with the hands re-placed is the honest check.
    const rounds = [...new Set(rows.map((r) => r.round))];
    let tested = 0;
    let right = 0;
    if (rounds.length >= 2) {
      for (const held of rounds) {
        const train = fit(rows.filter((r) => r.round !== held));
        if (!train) continue;
        for (const w of windows(rows.filter((r) => r.round === held))) {
          if (!train.means[w.state]) continue;
          tested++;
          if (classify(w.x, train).state === w.state) right++;
        }
      }
    }
    const heldOutAccuracy = tested > 0 ? right / tested : null;
    const gap = model.means.open!.map((v, i) => v - model.means.closed![i]);
    const separation = Math.sqrt(mahalanobis2(gap, model.precision));
    const reliable =
      heldOutAccuracy === null
        ? separation >= MIN_SEPARATION_ONE_TAKE
        : heldOutAccuracy >= MIN_HELD_OUT && separation >= MIN_SEPARATION;

    fingers[finger] = { ...model, heldOutAccuracy, separation, reliable };
  }
  return { version: 2, createdAt: new Date().toISOString(), fingers };
}

// ---------------------------------------------------------------------------
// Live reading
// ---------------------------------------------------------------------------

/** What the score asks of each finger for a given note. */
export function requiredStates(keys: KeyId[]): Record<Finger, FingerState> {
  const has = (k: KeyId) => keys.includes(k);
  return {
    T: has('T') ? 'closed' : 'open',
    L1: has('L1') ? 'closed' : has('ThA') ? 'a' : 'open',
    L2: has('L2') ? 'closed' : 'open',
    L3: has('L3') ? 'closed' : 'open',
    Lp: keys.some((k) => k.startsWith('Lp')) ? 'closed' : 'open',
    R1: has('R1') ? 'closed' : 'open',
    R2: has('R2') ? 'closed' : 'open',
    R3: has('R3') ? 'closed' : 'open',
    Rp: keys.some((k) => k.startsWith('Rp')) ? 'closed' : 'open',
  };
}

/**
 * Fingers busy on a key none of the calibration poses shows: the right index
 * pressing the side E♭/B♭ key (written E♭4, B♭5) and the left thumb rolled up
 * onto the register key with its hole open (throat B♭). The hole they would
 * normally cover is open, but the finger is bent onto a key and can look
 * exactly like it is down, so grading it as "open" fails correct playing. The
 * camera can't measure these, so for those notes they are left ungraded.
 */
export function unmeasuredFingers(keys: KeyId[]): Partial<Record<Finger, true>> {
  const has = (k: KeyId) => keys.includes(k);
  const out: Partial<Record<Finger, true>> = {};
  if (has('RS4') && !has('R1')) out.R1 = true;
  if (has('REG') && !has('T')) out.T = true;
  return out;
}

/**
 * Low-E and low-F can be fingered with either little finger, and the method
 * book shows both (as does the reference chart). Whichever one the player
 * uses, the note is right.
 */
function pinkyAlternatives(keys: KeyId[]): boolean {
  return keys.some((k) => k === 'LpE' || k === 'RpE' || k === 'LpF' || k === 'RpF');
}

export type FingerVerdict =
  /** Seen, trusted, and in the state the note needs. */
  | 'ok'
  /** Seen, trusted, and wrong. */
  | 'wrong'
  /** The hand it belongs to is not in frame. */
  | 'unseen'
  /** Calibration could not tell this finger's states apart. */
  | 'ungraded';

export interface FingerReading {
  /** Smoothed state per finger, null where the hand is missing. */
  states: Record<Finger, FingerState | null>;
  /** Probability of the reported state. */
  confidence: Record<Finger, number>;
  verdicts: Record<Finger, FingerVerdict>;
  /**
   * `match` — every graded finger is right.
   * `mismatch` — at least one graded finger is wrong.
   * `noHands` — a hand needed for grading is out of frame.
   */
  overall: 'match' | 'mismatch' | 'noHands';
  /** Fingers that are wrong, in the order a teacher would name them. */
  wrong: Finger[];
}

/**
 * Weight of each new frame in the running feature average (0-1). 1/4 averages
 * over roughly the last seven frames, matching WINDOW in calibration.
 */
const FEATURE_SMOOTHING = 1 / 4;
/** A finger only changes reported state once the new one is this likely. */
const SWITCH_AT = 0.65;

/**
 * Turns a stream of landmark frames into readings. Holds a little state so a
 * single noisy frame can't flip a finger.
 */
export class FingerTracker {
  private features: Partial<Record<Finger, number[]>> = {};
  private current: Partial<Record<Finger, FingerState>> = {};

  private calibration: Calibration;

  constructor(calibration: Calibration) {
    this.calibration = calibration;
  }

  reset() {
    this.features = {};
    this.current = {};
  }

  read(frame: FramePair, keys: KeyId[]): FingerReading {
    const need = requiredStates(keys);
    const unmeasured = unmeasuredFingers(keys);
    const states = {} as Record<Finger, FingerState | null>;
    const confidence = {} as Record<Finger, number>;
    const verdicts = {} as Record<Finger, FingerVerdict>;

    for (const finger of FINGERS) {
      const model = this.calibration.fingers[finger];
      const hand = frame[fingerHand(finger)];
      if (!hand) {
        delete this.features[finger];
        delete this.current[finger];
        states[finger] = null;
        confidence[finger] = 0;
        verdicts[finger] = 'unseen';
        continue;
      }

      if (!model.means.open) {
        states[finger] = null;
        confidence[finger] = 0;
        verdicts[finger] = 'ungraded';
        continue;
      }

      const x = fingerFeatures(hand, finger);
      const prev = this.features[finger];
      const smoothed = prev ? prev.map((p, i) => p + (x[i] - p) * FEATURE_SMOOTHING) : x;
      this.features[finger] = smoothed;

      const { state: top, probs } = classify(smoothed, model);
      const held = this.current[finger];
      const next = held && held !== top && (probs[top] ?? 0) < SWITCH_AT ? held : top;
      this.current[finger] = next;
      states[finger] = next;
      confidence[finger] = probs[next] ?? 0;

      if (!model.reliable || unmeasured[finger]) {
        verdicts[finger] = 'ungraded';
        continue;
      }
      let want = need[finger];
      // Throat A without an A pose recorded: all the camera can check is that
      // the index finger is off its hole.
      if (want === 'a' && !model.means.a) want = 'open';
      // Rolled onto the A key still leaves the L1 hole open, so that passes
      // wherever the score only asks for the hole to be uncovered.
      const ok = next === want || (want === 'open' && next === 'a');
      verdicts[finger] = ok ? 'ok' : 'wrong';
    }

    // Either little finger may take low E / F; accept the pair if exactly the
    // needed number of them is down.
    if (pinkyAlternatives(keys)) {
      const graded = (f: Finger) => verdicts[f] === 'ok' || verdicts[f] === 'wrong';
      if (graded('Lp') && graded('Rp')) {
        const down = (states.Lp === 'closed' ? 1 : 0) + (states.Rp === 'closed' ? 1 : 0);
        const v: FingerVerdict = down >= 1 ? 'ok' : 'wrong';
        verdicts.Lp = v;
        verdicts.Rp = v;
      }
    }

    const wrong = FINGERS.filter((f) => verdicts[f] === 'wrong');
    const missing = FINGERS.some(
      (f) => verdicts[f] === 'unseen' && this.calibration.fingers[f].reliable
    );
    const overall = missing ? 'noHands' : wrong.length ? 'mismatch' : 'match';
    return { states, confidence, verdicts, overall, wrong };
  }
}

/** How a finger is named in feedback. */
export const FINGER_LABEL: Record<Finger, string> = {
  T: 'Left thumb',
  L1: 'Left index',
  L2: 'Left middle',
  L3: 'Left ring',
  Lp: 'Left pinky',
  R1: 'Right index',
  R2: 'Right middle',
  R3: 'Right ring',
  Rp: 'Right pinky',
};

/** One short line telling the player what to change. */
export function describeWrong(reading: FingerReading, keys: KeyId[]): string | null {
  if (reading.overall === 'noHands') return 'Show both hands 🙌';
  if (!reading.wrong.length) return null;
  const need = requiredStates(keys);
  const f = reading.wrong[0];
  const want = need[f];
  const what = want === 'closed' ? '⬇️' : want === 'a' ? '→ A key' : '⬆️';
  const more = reading.wrong.length > 1 ? ` +${reading.wrong.length - 1}` : '';
  return `${FINGER_LABEL[f]} ${what}${more}`;
}
