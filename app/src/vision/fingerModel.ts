import { FINGERINGS, type KeyId } from '../data/fingerings';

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
 *
 * Two things matter more than the classifier itself:
 *
 * - Where the camera sits. Lifting a finger off a hole moves it away from the
 *   front of the instrument, which for a camera straight in front is almost
 *   pure depth — the one direction a single camera measures worst (MediaPipe's
 *   depth is learned mostly from synthetic data). The one published study
 *   found on reading clarinet fingerings from video (Zinemanas et al., ICCV-W
 *   2017) used a front view and named "finger hovering just above the hole"
 *   as its main failure. From about 45° to the side the same lift shows up across the
 *   image, so the 2D landmarks — which the hand model is trained on directly —
 *   carry it. Each finger keeps the image features only if they hold up in
 *   calibration (see buildCalibration).
 * - Reading the fingering as a whole. Fingers are decided together (see
 *   decode), with the note the player is trying to play as the prior and the
 *   chart's other fingerings as the likely mistakes, so one unsure finger
 *   doesn't flag a correct fingering and a clear mistake still does.
 */

/** 3D point. MediaPipe world landmarks are metres around the hand's centre. */
export type Vec3 = [number, number, number];

/** One hand as the camera page reports it: 21 world and 21 image landmarks. */
export interface HandFrame {
  world: Vec3[];
  /** Normalised image coordinates (0-1 across each axis). */
  image: [number, number][];
  /** Video width / height, to put the image coordinates on one scale. */
  aspect?: number;
}

/** The player's hands, already sorted by the page: left is the upper hand. */
export interface FramePair {
  L: HandFrame | null;
  R: HandFrame | null;
}

/**
 * What the camera can actually tell apart. The two little fingers each cover
 * a cluster of four keys; all the camera can see is whether the finger is
 * down on one of them, not which one. The left thumb is left out: it sits
 * behind the instrument, and the landmarks MediaPipe reports for it there are
 * guesses, not measurements.
 */
export type Finger = 'L1' | 'L2' | 'L3' | 'Lp' | 'R1' | 'R2' | 'R3' | 'Rp';

export const FINGERS: Finger[] = ['L1', 'L2', 'L3', 'Lp', 'R1', 'R2', 'R3', 'Rp'];

/** `a` is the left index rolled up onto the throat A key. */
export type FingerState = 'open' | 'closed' | 'a';

/** The calibration poses. Each one fixes the state of every finger. */
export type Pose = 'open' | 'closed' | 'a';

export const POSE_STATES: Record<Pose, Record<Finger, FingerState>> = {
  // Written G4: every finger hovering just off its hole.
  open: { L1: 'open', L2: 'open', L3: 'open', Lp: 'open', R1: 'open', R2: 'open', R3: 'open', Rp: 'open' },
  // Every hole covered and both little fingers down on a key.
  closed: { L1: 'closed', L2: 'closed', L3: 'closed', Lp: 'closed', R1: 'closed', R2: 'closed', R3: 'closed', Rp: 'closed' },
  // Written A4: only the throat A key, everything else off.
  a: { L1: 'a', L2: 'open', L3: 'open', Lp: 'open', R1: 'open', R2: 'open', R3: 'open', Rp: 'open' },
};

/** Which hand and which landmarks (base → tip) each finger is read from. */
const FINGER_JOINTS: Record<Finger, { hand: 'L' | 'R'; joints: [number, number, number, number] }> = {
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
 * The same idea in the image: a 2D frame turned with the back of the hand
 * (wrist → middle knuckle) and scaled by its length, centred on the finger's
 * own knuckle so the wrist's placement doesn't leak in.
 */
function imageBasis(hand: HandFrame, origin: number) {
  const k = hand.aspect ?? 1;
  const at = (i: number): [number, number] => [hand.image[i][0] * k, hand.image[i][1]];
  const [wx, wy] = at(0);
  const [mx, my] = at(9);
  const size = Math.max(1e-6, Math.hypot(mx - wx, my - wy));
  const ux = (mx - wx) / size;
  const uy = (my - wy) / size;
  const [ox, oy] = at(origin);
  return (i: number): [number, number] => {
    const [x, y] = at(i);
    const dx = x - ox;
    const dy = y - oy;
    return [(dx * uy - dy * ux) / size, (dx * ux + dy * uy) / size];
  };
}

/**
 * Per-finger feature vector: the three outer joints in 3D hand space (9
 * values), the two bends that change most when a finger lifts (2 values), and
 * the same three joints in the image (6 values).
 */
export function fingerFeatures(hand: HandFrame, finger: Finger): number[] {
  const w = hand.world;
  const toLocal = handBasis(w);
  const [j0, j1, j2, j3] = FINGER_JOINTS[finger].joints;
  const inImage = imageBasis(hand, j0);
  return [
    ...toLocal(w[j1]),
    ...toLocal(w[j2]),
    ...toLocal(w[j3]),
    bend(w[j0], w[j1], w[j2]),
    bend(w[j1], w[j2], w[j3]),
    ...inImage(j1),
    ...inImage(j2),
    ...inImage(j3),
  ];
}

/** Minimum spread per feature: 3D positions (hand-length units), radians, image positions. */
const STD_FLOOR = [
  0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012,
  0.035, 0.035,
  0.01, 0.01, 0.01, 0.01, 0.01, 0.01,
];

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
  /**
   * Running totals behind `means` and `precision`, so frames from playing
   * can be folded in later (see learnFromPlay). Missing on calibrations saved
   * before learning existed; those start from a prior built off the model.
   */
  stats?: Partial<Record<FingerState, StateStats>>;
  /**
   * How far a state's average moves from one take to the next (the hands
   * re-placed), from calibration. Added to the frame-to-frame spread, which on
   * its own is far too tight: frames of one hold barely vary, so features
   * that shift with every grip — the image ones especially — would be trusted
   * as if they never moved.
   */
  takeCov?: number[][];
  /** Frames learned from play, per state; decides when a finger may start grading. */
  learned?: Partial<Record<FingerState, number>>;
}

/** Count, sum and sum of outer products of one state's feature vectors. */
export interface StateStats {
  n: number;
  sum: number[];
  scatter: number[][];
}

export interface Calibration {
  version: 3;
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

/** `take` is one hold: a pose in a round. The hands are placed afresh for each. */
type Row = { state: FingerState; round: number; take: string; x: number[] };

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

const STATES: FingerState[] = ['open', 'closed', 'a'];
/** Length of a feature vector (see fingerFeatures). */
const DIMS = 17;
/** The 3D part comes first; the image part may be left off (see buildCalibration). */
const WORLD_DIMS = 11;

function emptyStats(): StateStats {
  return { n: 0, sum: new Array(DIMS).fill(0), scatter: Array.from({ length: DIMS }, () => new Array(DIMS).fill(0)) };
}

function addTo(s: StateStats, x: number[]) {
  s.n++;
  for (let i = 0; i < DIMS; i++) {
    s.sum[i] += x[i];
    for (let j = 0; j < DIMS; j++) s.scatter[i][j] += x[i] * x[j];
  }
}

function scaleStats(s: StateStats, k: number) {
  s.n *= k;
  for (let i = 0; i < DIMS; i++) {
    s.sum[i] *= k;
    for (let j = 0; j < DIMS; j++) s.scatter[i][j] *= k;
  }
}

function statsOfRows(rows: Row[]): Partial<Record<FingerState, StateStats>> {
  const out: Partial<Record<FingerState, StateStats>> = {};
  for (const r of rows) addTo((out[r.state] ??= emptyStats()), r.x);
  return out;
}

/**
 * Means per state and a pooled, shrunk covariance, from running totals. The
 * within-state scatter of each state is its sum of outer products less n·μμᵀ.
 */
function fitStats(
  stats: Partial<Record<FingerState, StateStats>>,
  takeCov?: number[][],
  dims = DIMS
): Pick<FingerModel, 'means' | 'precision'> | null {
  const means: Partial<Record<FingerState, number[]>> = {};
  const used: FingerState[] = [];
  for (const state of STATES) {
    const st = stats[state];
    if (!st || st.n < MIN_FRAMES) continue;
    means[state] = st.sum.slice(0, dims).map((v) => v / st.n);
    used.push(state);
  }
  if (!means.open || !means.closed) return null;

  const cov = Array.from({ length: dims }, () => new Array(dims).fill(0));
  let n = 0;
  for (const state of used) {
    const st = stats[state]!;
    const mu = means[state]!;
    for (let i = 0; i < dims; i++)
      for (let j = 0; j < dims; j++) cov[i][j] += st.scatter[i][j] - st.n * mu[i] * mu[j];
    n += st.n;
  }
  const dof = Math.max(1, n - used.length);
  for (let i = 0; i < dims; i++) {
    for (let j = 0; j < dims; j++) cov[i][j] = (cov[i][j] / dof) * (i === j ? 1 : 1 - SHRINK);
    cov[i][i] += (STD_FLOOR[i] ?? 0.01) ** 2;
  }
  if (takeCov) for (let i = 0; i < dims; i++) for (let j = 0; j < dims; j++) cov[i][j] += takeCov[i][j];
  return { means, precision: invert(cov) };
}

function fit(rows: Row[], takeCov?: number[][], dims = DIMS): Pick<FingerModel, 'means' | 'precision'> | null {
  return fitStats(statsOfRows(rows), takeCov, dims);
}

/**
 * Covariance of each state's per-hold average around its overall average,
 * pooled over the states held more than once (in "open" every finger but the
 * left index is held twice a round: the open pose and the A pose). null if
 * no state was.
 */
function takeSpread(rows: Row[]): number[][] | null {
  const out = Array.from({ length: DIMS }, () => new Array(DIMS).fill(0));
  let used = 0;
  for (const state of STATES) {
    const mine = rows.filter((r) => r.state === state);
    const takes = [...new Set(mine.map((r) => r.take))];
    if (takes.length < 2) continue;
    const takeMeans = takes.map((take) => {
      const xs = mine.filter((r) => r.take === take).map((r) => r.x);
      return xs[0].map((_, d) => xs.reduce((s, x) => s + x[d], 0) / xs.length);
    });
    const mu = takeMeans[0].map((_, d) => takeMeans.reduce((s, m) => s + m[d], 0) / takeMeans.length);
    for (const m of takeMeans)
      for (let i = 0; i < DIMS; i++)
        for (let j = 0; j < DIMS; j++) out[i][j] += ((m[i] - mu[i]) * (m[j] - mu[j])) / (takes.length - 1);
    used++;
  }
  if (!used) return null;
  return out.map((row) => row.map((v) => v / used));
}

/** Log-likelihood of each modelled state, up to a shared constant. */
function logLikelihoods(x: number[], model: Pick<FingerModel, 'means' | 'precision'>) {
  const out: [FingerState, number][] = [];
  for (const [state, mu] of Object.entries(model.means) as [FingerState, number[]][]) {
    out.push([state, -0.5 * mahalanobis2(mu.map((m, i) => x[i] - m), model.precision)]);
  }
  return out;
}

function classify(x: number[], model: Pick<FingerModel, 'means' | 'precision'>) {
  let best: FingerState = 'open';
  let bestLL = -Infinity;
  for (const [state, ll] of logLikelihoods(x, model)) {
    if (ll > bestLL) {
      bestLL = ll;
      best = state;
    }
  }
  return { state: best };
}

function rowsFor(samples: Sample[], finger: Finger): Row[] {
  const out: Row[] = [];
  for (const s of samples) {
    const hand = s.frame[fingerHand(finger)];
    if (!hand) continue;
    out.push({
      state: POSE_STATES[s.pose][finger],
      round: s.round,
      take: `${s.pose}:${s.round}`,
      x: fingerFeatures(hand, finger),
    });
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

/**
 * Train on all rounds but one, test on that one, each in turn. Frames within
 * a single hold are near-duplicates, so testing on them would flatter the
 * model; a round with the hands re-placed is the honest check. The spread
 * between holds is measured on the training rounds alone too: taken from all
 * of them, it already "knows" the shift it is being tested on. null with a
 * single round.
 */
function heldOut(rows: Row[], dims: number): number | null {
  const rounds = [...new Set(rows.map((r) => r.round))];
  if (rounds.length < 2) return null;
  let tested = 0;
  let right = 0;
  for (const held of rounds) {
    const trainRows = rows.filter((r) => r.round !== held);
    const train = fit(trainRows, takeSpread(trainRows) ?? undefined, dims);
    if (!train) continue;
    for (const w of windows(rows.filter((r) => r.round === held))) {
      if (!train.means[w.state]) continue;
      tested++;
      if (classify(w.x, train).state === w.state) right++;
    }
  }
  return tested > 0 ? right / tested : null;
}

export function buildCalibration(samples: Sample[]): Calibration {
  const fingers = {} as Record<Finger, FingerModel>;
  for (const finger of FINGERS) {
    const rows = rowsFor(samples, finger);

    // The image features help when the camera sits off to the side and can
    // hurt when it doesn't (they shift with every grip), so each finger keeps
    // them only if they hold up better on the held-out round. 3D wins a tie.
    const world = heldOut(rows, WORLD_DIMS);
    const all = heldOut(rows, DIMS);
    const useImage = all !== null && all > (world ?? -1);
    const dims = useImage ? DIMS : WORLD_DIMS;
    const heldOutAccuracy = useImage ? all : world;

    const spread = takeSpread(rows) ?? undefined;
    const model = fit(rows, spread, dims);
    if (!model) {
      fingers[finger] = { means: {}, precision: [], heldOutAccuracy: null, separation: 0, reliable: false };
      continue;
    }
    const gap = model.means.open!.map((v, i) => v - model.means.closed![i]);
    const separation = Math.sqrt(mahalanobis2(gap, model.precision));
    const reliable =
      heldOutAccuracy === null
        ? separation >= MIN_SEPARATION_ONE_TAKE
        : heldOutAccuracy >= MIN_HELD_OUT && separation >= MIN_SEPARATION;

    fingers[finger] = {
      ...model,
      heldOutAccuracy,
      separation,
      reliable,
      stats: statsOfRows(rows),
      takeCov: spread,
    };
  }
  return { version: 3, createdAt: new Date().toISOString(), fingers };
}

// ---------------------------------------------------------------------------
// Learning from play
// ---------------------------------------------------------------------------
//
// When the mic hears the right note, the fingering was almost certainly the
// one the score asks for, so the camera frames from that moment are labelled
// examples for free. Folding them in keeps each finger's model fitted to the
// player's own hands, camera and light as those drift, and lets the camera
// start with no calibration at all: fingers begin ungraded and switch on one
// by one as they are learned.

/** Frames kept per state; older ones fade so the model follows drift. */
const LEARN_CAP = 400;
/** Frames from play needed in both states before an uncalibrated finger grades. */
const LEARN_MIN_FRAMES = 40;
/**
 * Gap a finger learned from play needs before it grades. Lower than the
 * one-take calibration bar: play data comes from many notes and hand
 * placements, so its spread already includes take-to-take variation, and
 * grading averages about seven frames on top of that.
 */
const LEARN_MIN_SEPARATION = 2.5;
/** How many frames a saved model (without totals) counts as, when learning starts from it. */
const PRIOR_FRAMES = 40;

/** Totals equivalent to a fitted model, for calibrations saved before learning. */
function priorStats(m: FingerModel): Partial<Record<FingerState, StateStats>> {
  if (!m.means.open || !m.precision.length) return {};
  const cov = invert(m.precision);
  const out: Partial<Record<FingerState, StateStats>> = {};
  for (const state of STATES) {
    const mu = m.means[state];
    if (!mu) continue;
    const n = PRIOR_FRAMES;
    out[state] = {
      n,
      sum: mu.map((v) => v * n),
      scatter: cov.map((row, i) => row.map((c, j) => c * (n - 1) + n * mu[i] * mu[j])),
    };
  }
  return out;
}

function cloneStats(stats: Partial<Record<FingerState, StateStats>>): Partial<Record<FingerState, StateStats>> {
  const out: Partial<Record<FingerState, StateStats>> = {};
  for (const [k, s] of Object.entries(stats) as [FingerState, StateStats][]) {
    out[k] = { n: s.n, sum: [...s.sum], scatter: s.scatter.map((r) => [...r]) };
  }
  return out;
}

/** A camera that knows nothing yet: every finger ungraded until learned. */
export function emptyCalibration(): Calibration {
  const fingers = {} as Record<Finger, FingerModel>;
  for (const f of FINGERS) {
    fingers[f] = { means: {}, precision: [], heldOutAccuracy: null, separation: 0, reliable: false, stats: {} };
  }
  return { version: 3, createdAt: new Date().toISOString(), fingers };
}

/** Fingers currently graded, for the visible-finger learning indicator. */
export function gradedCount(cal: Calibration): number {
  return FINGERS.filter((f) => cal.fingers[f].reliable).length;
}

/**
 * Folds frames taken while the right note was sounding into the calibration.
 * Fingers the note doesn't pin down (a side key, either little finger for low
 * E/F) learn nothing from it. Returns the same object when nothing changed.
 */
export function learnFromPlay(cal: Calibration, frames: FramePair[], keys: KeyId[]): Calibration {
  if (!frames.length) return cal;
  const need = requiredStates(keys);
  const skip = unmeasuredFingers(keys);
  const eitherPinky = pinkyAlternatives(keys);
  let fingers: Record<Finger, FingerModel> | null = null;

  for (const f of FINGERS) {
    if (skip[f] || (eitherPinky && (f === 'Lp' || f === 'Rp'))) continue;
    const xs = frames.flatMap((fr) => {
      const hand = fr[fingerHand(f)];
      return hand ? [fingerFeatures(hand, f)] : [];
    });
    if (!xs.length) continue;

    const m = cal.fingers[f];
    const state = need[f];
    const stats = cloneStats(m.stats ?? priorStats(m));
    const st = (stats[state] ??= emptyStats());
    if (st.n + xs.length > LEARN_CAP) scaleStats(st, Math.max(0, LEARN_CAP - xs.length) / st.n);
    xs.forEach((x) => addTo(st, x));
    const learned = { ...m.learned, [state]: (m.learned?.[state] ?? 0) + xs.length };

    const fitted = fitStats(stats, m.takeCov, m.means.open?.length ?? DIMS);
    let next: FingerModel;
    if (!fitted) {
      next = { ...m, stats, learned };
    } else {
      const gap = fitted.means.open!.map((v, i) => v - fitted.means.closed![i]);
      const separation = Math.sqrt(mahalanobis2(gap, fitted.precision));
      const enough = (learned.open ?? 0) >= LEARN_MIN_FRAMES && (learned.closed ?? 0) >= LEARN_MIN_FRAMES;
      // Already trusted: stays so while the states stay apart. New: needs
      // enough play in both states and a clear gap.
      const reliable =
        separation >= MIN_SEPARATION && (m.reliable || (enough && separation >= LEARN_MIN_SEPARATION));
      next = { ...m, ...fitted, separation, reliable, stats, learned };
    }
    (fingers ??= { ...cal.fingers })[f] = next;
  }
  return fingers ? { ...cal, fingers } : cal;
}

// ---------------------------------------------------------------------------
// Live reading
// ---------------------------------------------------------------------------

/** What the score asks of each finger for a given note. */
export function requiredStates(keys: KeyId[]): Record<Finger, FingerState> {
  const has = (k: KeyId) => keys.includes(k);
  return {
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
 * pressing the side E♭/B♭ key (written E♭4, B♭5). Its hole is open, but the
 * finger is bent onto a key and can look exactly like it is down, so grading
 * it as "open" fails correct playing. The camera can't measure this, so for
 * those notes it is left ungraded.
 */
export function unmeasuredFingers(keys: KeyId[]): Partial<Record<Finger, true>> {
  const has = (k: KeyId) => keys.includes(k);
  const out: Partial<Record<Finger, true>> = {};
  if (has('RS4') && !has('R1')) out.R1 = true;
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
/**
 * The classifier's log-likelihoods are divided by this before fingers are
 * combined. They come out overconfident: frames of one hold are far from
 * independent, and a re-grip shifts every one of them at once.
 */
const LL_TEMPERATURE = 1;
/** Prior cost, in nats, of each finger being off what the note asks. */
const OFF_COST = 1;
/** Prior credit for a wrong fingering that is another note of the chart — the usual slip. */
const CHART_CREDIT = 0.5;
/** A mistake is reported once the asked-for fingering is this unlikely… */
const MISMATCH_BELOW = 0.30;
/** …and cleared once it is back above this, so the verdict doesn't flicker. */
const MATCH_ABOVE = 0.50;

/** Every fingering in the chart, as finger states. */
const CHART: Record<Finger, FingerState>[] = FINGERINGS.map((f) => requiredStates(f.keys));

/**
 * Whether a finger in state `got` does what `want` asks. Rolled onto the A key
 * still leaves the L1 hole open, so that passes wherever only the hole needs
 * to be open.
 */
const satisfies = (want: FingerState, got: FingerState) =>
  got === want || (want === 'open' && got === 'a');

type Assignment = Partial<Record<Finger, FingerState>>;

interface Decoded {
  /** Probability the fingering is the one asked for. */
  pRight: number;
  /** The most likely fingering that isn't the one asked for, if any. */
  bestWrong: Assignment | null;
  /** Probability of each state, per finger. */
  marginals: Partial<Record<Finger, Partial<Record<FingerState, number>>>>;
}

/**
 * Weighs every combination of the graded fingers' states together (at most
 * 3·2⁷ of them). Each scores its fingers' log-likelihoods plus a prior: the
 * fingering the note asks for is the default, each finger off it costs
 * OFF_COST, and a wrong fingering that is some other note in the chart gets
 * CHART_CREDIT of that back. An unsure finger is then read as what the note
 * asks, while a clear slip — usually a neighbouring note's fingering — still
 * wins.
 */
function decode(
  lls: Partial<Record<Finger, [FingerState, number][]>>,
  want: Assignment,
  eitherPinky: boolean
): Decoded {
  const graded = FINGERS.filter((f) => lls[f]);
  const pinkyPair = eitherPinky && !!lls.Lp && !!lls.Rp;
  const hasA = (f: Finger) => lls[f]!.some(([s]) => s === 'a');

  const off = (h: Assignment) => {
    let n = 0;
    for (const f of graded) {
      if (pinkyPair && (f === 'Lp' || f === 'Rp')) continue;
      if (!satisfies(want[f]!, h[f]!)) n++;
    }
    // Either little finger may take low E / F.
    if (pinkyPair && h.Lp !== 'closed' && h.Rp !== 'closed') n++;
    return n;
  };
  const inChart = (h: Assignment) =>
    CHART.some((c) =>
      graded.every((f) => satisfies(c[f] === 'a' && !hasA(f) ? 'open' : c[f], h[f]!))
    );

  const hyps: { h: Assignment; score: number; right: boolean }[] = [];
  const walk = (i: number, h: Assignment, ll: number) => {
    if (i === graded.length) {
      const n = off(h);
      const prior = -OFF_COST * n + (n > 0 && inChart(h) ? CHART_CREDIT : 0);
      hyps.push({ h: { ...h }, score: ll + prior, right: n === 0 });
      return;
    }
    const f = graded[i];
    for (const [state, v] of lls[f]!) {
      h[f] = state;
      walk(i + 1, h, ll + v);
    }
    delete h[f];
  };
  walk(0, {}, 0);

  const top = Math.max(...hyps.map((x) => x.score));
  let z = 0;
  let right = 0;
  let bestWrong: { h: Assignment; score: number } | null = null;
  const marginals: Decoded['marginals'] = {};
  for (const x of hyps) {
    const p = Math.exp(x.score - top);
    z += p;
    if (x.right) right += p;
    else if (!bestWrong || x.score > bestWrong.score) bestWrong = x;
    for (const f of graded) {
      const m = (marginals[f] ??= {});
      m[x.h[f]!] = (m[x.h[f]!] ?? 0) + p;
    }
  }
  for (const f of graded) for (const s of Object.keys(marginals[f]!) as FingerState[]) marginals[f]![s]! /= z;
  return { pRight: right / z, bestWrong: bestWrong?.h ?? null, marginals };
}

function argmax(p: Partial<Record<FingerState, number>>): [FingerState, number] {
  let best: [FingerState, number] = ['open', -1];
  for (const [s, v] of Object.entries(p) as [FingerState, number][]) if (v > best[1]) best = [s, v];
  return best;
}

function softmax(lls: [FingerState, number][]): Partial<Record<FingerState, number>> {
  const top = Math.max(...lls.map(([, v]) => v));
  const out: Partial<Record<FingerState, number>> = {};
  let z = 0;
  for (const [s, v] of lls) z += out[s] = Math.exp(v - top);
  for (const [s] of lls) out[s]! /= z;
  return out;
}

/**
 * Turns a stream of landmark frames into readings. Holds a little state so a
 * single noisy frame can't flip the verdict.
 */
export class FingerTracker {
  private features: Partial<Record<Finger, number[]>> = {};
  /** Whether a mistake is currently being reported (see MISMATCH_BELOW). */
  private showingWrong = false;

  private calibration: Calibration;

  constructor(calibration: Calibration) {
    this.calibration = calibration;
  }

  reset() {
    this.features = {};
    this.showingWrong = false;
  }

  /** Swaps in an updated calibration (learning from play) without dropping the smoothing. */
  update(calibration: Calibration) {
    this.calibration = calibration;
  }

  read(frame: FramePair, keys: KeyId[]): FingerReading {
    const need = requiredStates(keys);
    const unmeasured = unmeasuredFingers(keys);
    const eitherPinky = pinkyAlternatives(keys);
    const states = {} as Record<Finger, FingerState | null>;
    const confidence = {} as Record<Finger, number>;
    const verdicts = {} as Record<Finger, FingerVerdict>;
    const lls: Partial<Record<Finger, [FingerState, number][]>> = {};
    const want: Assignment = {};

    for (const finger of FINGERS) {
      const model = this.calibration.fingers[finger];
      const hand = frame[fingerHand(finger)];
      if (!hand) {
        delete this.features[finger];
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

      const ll = logLikelihoods(smoothed, model).map(
        ([s, v]): [FingerState, number] => [s, v / LL_TEMPERATURE]
      );
      // On its own, for fingers that are shown but not graded.
      [states[finger], confidence[finger]] = argmax(softmax(ll));

      if (!model.reliable || unmeasured[finger]) {
        verdicts[finger] = 'ungraded';
        continue;
      }
      lls[finger] = ll;
      // Throat A without an A pose recorded: all the camera can check is that
      // the index finger is off its hole.
      want[finger] = need[finger] === 'a' && !model.means.a ? 'open' : need[finger];
    }

    // Low E / F take either little finger, so they're only judged as a pair.
    if (eitherPinky && !(lls.Lp && lls.Rp)) {
      for (const f of ['Lp', 'Rp'] as Finger[]) {
        if (!lls[f]) continue;
        delete lls[f];
        verdicts[f] = 'ungraded';
      }
    }

    const d = decode(lls, want, eitherPinky);
    this.showingWrong = this.showingWrong ? d.pRight < MATCH_ABOVE : d.pRight < MISMATCH_BELOW;
    const slip = this.showingWrong ? d.bestWrong : null;
    const pinkiesUp = eitherPinky && slip?.Lp !== 'closed' && slip?.Rp !== 'closed';

    for (const f of Object.keys(lls) as Finger[]) {
      [states[f], confidence[f]] = argmax(d.marginals[f]!);
      const wrong =
        !!slip &&
        (eitherPinky && (f === 'Lp' || f === 'Rp') ? pinkiesUp : !satisfies(want[f]!, slip[f]!));
      verdicts[f] = wrong ? 'wrong' : 'ok';
      // Show the slip being reported, not each finger's own best guess.
      if (slip) states[f] = slip[f]!;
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
  // From what the finger is doing: with either pinky allowed, "want" alone can point the wrong way.
  const what = want === 'a' ? '→ A key' : reading.states[f] === 'closed' ? '⬆️' : '⬇️';
  const more = reading.wrong.length > 1 ? ` +${reading.wrong.length - 1}` : '';
  return `${FINGER_LABEL[f]} ${what}${more}`;
}
