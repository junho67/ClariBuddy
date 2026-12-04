/**
 * Converts the reference clarinet (reference/Clarinet3dmodel.zip, a 3ds Max
 * OBJ) into assets/clarinet.glb, the model the app shows.
 *
 * The OBJ is one object, but its faces form separate connected pieces — the
 * body, each ring, each pad cup, each arm, rod and spatula. Each piece is
 * written out as its own node so the scene can light and move individual keys,
 * and the pieces that make up a fingering key are tagged with its KeyId.
 *
 * Geometry is re-expressed in the procedural model's frame: +Y up from the bell
 * rim at 0 to the mouthpiece tip at HEIGHT, bore on the Y axis, finger holes
 * facing +Z, player's left on +X. The OBJ is Z-up with the holes facing -Y, so
 * that is a 90° tilt plus a half turn — a rotation, never a mirror, so the
 * left- and right-hand keys stay on the correct sides.
 *
 * Run: node scripts/convert-reference-clarinet.mjs
 */
import { readFileSync, writeFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const HEIGHT = 10.48; // must match clarinetScene.js

// ---- read the OBJ straight out of the zip -----------------------------------
const tmp = mkdtempSync(join(tmpdir(), 'clarinet-ref-'));
execSync(`unzip -q -o "${join(root, '../reference/Clarinet3dmodel.zip')}" -d "${tmp}"`);
function findObj(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { const r = findObj(p); if (r) return r; }
    else if (e.name.toLowerCase().endsWith('.obj')) return p;
  }
  return null;
}
const objPath = findObj(tmp);
if (!objPath) throw new Error('no .obj inside reference/Clarinet3dmodel.zip');

const V = [], N = [], T = [], F = [];
for (const line of readFileSync(objPath, 'utf8').split('\n')) {
  const p = line.trim().split(/\s+/);
  if (p[0] === 'v') V.push([+p[1], +p[3], -p[2]]); // Z-up -> Y-up
  else if (p[0] === 'vn') N.push([+p[1], +p[3], -p[2]]);
  else if (p[0] === 'vt') T.push([+p[1], +p[2]]);
  else if (p[0] === 'f') F.push(p.slice(1).map((s) => s.split('/').map((n) => +n - 1)));
}

// ---- connected pieces --------------------------------------------------------
const parent = Int32Array.from(V, (_, i) => i);
const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
for (const f of F) for (let k = 1; k < f.length; k++) {
  const a = find(f[0][0]), b = find(f[k][0]);
  if (a !== b) parent[a] = b;
}
const byRoot = new Map();
F.forEach((f, fi) => {
  const r = find(f[0][0]);
  if (!byRoot.has(r)) byRoot.set(r, []);
  byRoot.get(r).push(fi);
});
// Pieces keep the order their first face appears in the file, so the numbers
// in KEYS below stay valid as long as the reference model does not change.
const pieces = [...byRoot.values()];
const BODY = pieces.reduce((best, p, i) => (p.length > pieces[best].length ? i : best), 0);

function bounds(faces) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  let u = 0, n = 0;
  for (const fi of faces) for (const [vi, ti] of F[fi]) {
    const v = V[vi];
    for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], v[i]); mx[i] = Math.max(mx[i], v[i]); }
    u += T[ti] ? T[ti][0] : 0; n++;
  }
  return { mn, mx, u: u / n };
}

// The body is the largest piece; its axis and length define the frame.
const body = bounds(pieces[BODY]);
const AX = (body.mn[0] + body.mx[0]) / 2;
const AZ = (body.mn[2] + body.mx[2]) / 2;
const Y0 = body.mn[1];
const K = HEIGHT / (body.mx[1] - body.mn[1]);
const toApp = (v) => [-(v[0] - AX) * K, (v[1] - Y0) * K, -(v[2] - AZ) * K];
const nToApp = (n) => [-n[0], n[1], -n[2]];

/**
 * Which pieces make up each fingering key, identified from the piece list and
 * labelled renders of the reference. A key's first piece is the part the
 * finger touches; `arm` pieces carry it to its rod and move with it.
 */
const KEYS = {
  T: { touch: [65], arm: [66] },
  L1: { touch: [39], arm: [40] },
  L2: { touch: [63], arm: [64] },
  L3: { touch: [37], arm: [38] },
  R1: { touch: [35], arm: [36] },
  R2: { touch: [33], arm: [34] },
  R3: { touch: [31], arm: [32] },
  REG: { touch: [11], arm: [] },
  ThA: { touch: [70], arm: [] },
  ThGs: { touch: [69], arm: [] },
  RS4: { touch: [13], arm: [] },
  LpE: { touch: [8], arm: [] },
  LpF: { touch: [7], arm: [] },
  LpFs: { touch: [9], arm: [] },
  LpGs: { touch: [15], arm: [] },
  RpE: { touch: [47], arm: [48] },
  RpF: { touch: [41], arm: [42] },
  RpFs: { touch: [43], arm: [44] },
  RpGs: { touch: [45], arm: [46] }
};
/**
 * The one correction made to the reference geometry.
 *
 * The model puts the left little-finger E/B, F/C and F#/C# spatulas level with
 * the right index finger's ring, about 9cm below L3. No hand reaches that with
 * the other fingers on L1-L3, and no real clarinet is laid out that way: the
 * levers sit at the top of the lower joint, just under the tenon ring. They are
 * lifted there unchanged, and the top half of each crossover rod is stretched
 * so it still meets its spatula; the pads and the rest of the rod stay put.
 */
const LIFT = { 8: 0.46, 7: 0.46, 9: 1.22 };       // spatula piece -> dy (app units)
/**
 * Second correction, on the back of the upper joint: the model's thumb ring
 * sits level with L3, well below where the thumb's base is, so the thumb had
 * to hang down across it. On a real clarinet the thumb hole is up near L1,
 * with the register key just above it. The ring (with its arm and axle) goes
 * up to level with the thumb's base, and the register key goes up by nearly
 * as much so its lower end still clears the ring; its top stops just short of
 * the joint's top band.
 */
for (const p of [65, 66, 30]) LIFT[p] = 0.64;   // thumb ring, arm, axle
LIFT[11] = 0.56;                                // register key
/**
 * The ring also sits 10° off the centre of the back towards the player's left,
 * away from where the thumb pad falls. Turned 20° round the bore it is centred
 * under the register key, as on a real clarinet.
 */
const TURN = { 65: 20, 66: 20, 30: 20 };        // piece -> degrees round the bore
const STRETCH = { 23: 0.46, 24: 0.46, 25: 1.22 };  // rod piece -> how far its top moves

/** Non-key pieces fingers rest on. */
const RESTS = { thumbRest: 73 };
const pieceKey = {};
for (const [id, p] of Object.entries(RESTS)) pieceKey[p] = { rest: id };
for (const [id, k] of Object.entries(KEYS)) {
  for (const p of k.touch) pieceKey[p] = { key: id, role: 'touch' };
  for (const p of k.arm) pieceKey[p] = { key: id, role: 'arm' };
}

// ---- body radius profile (for finger placement on this model) ---------------
const STEP = 0.05;
const profile = new Array(Math.ceil(HEIGHT / STEP) + 1).fill(0);
for (const fi of pieces[BODY]) for (const [vi] of F[fi]) {
  const p = toApp(V[vi]);
  const b = Math.round(p[1] / STEP);
  profile[b] = Math.max(profile[b], Math.hypot(p[0], p[2]));
}
for (let i = 1; i < profile.length; i++) if (!profile[i]) profile[i] = profile[i - 1];

// ---- geometry ----------------------------------------------------------------
const bin = [];
let binLen = 0;
const bufferViews = [], accessors = [], meshes = [], nodes = [];
function pushBuffer(typed, target) {
  const pad = (4 - (binLen % 4)) % 4;
  if (pad) { bin.push(Buffer.alloc(pad)); binLen += pad; }
  const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  bufferViews.push({ buffer: 0, byteOffset: binLen, byteLength: buf.length, target });
  bin.push(buf);
  binLen += buf.length;
  return bufferViews.length - 1;
}

// Rod extents in the app frame, for the stretch.
const rodSpan = {};
for (const pi of Object.keys(STRETCH)) {
  let lo = Infinity, hi = -Infinity;
  for (const fi of pieces[pi]) for (const [vi] of F[fi]) {
    const y = toApp(V[vi])[1];
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  rodSpan[pi] = [lo, hi];
}
function turn(pi, v) {
  const d = (TURN[pi] || 0) * Math.PI / 180;
  if (!d) return v;
  const c = Math.cos(d), sn = Math.sin(d);
  return [v[0] * c + v[2] * sn, v[1], -v[0] * sn + v[2] * c];
}
function adjust(pi, p) {
  p = turn(pi, p);
  if (LIFT[pi]) p[1] += LIFT[pi];
  if (STRETCH[pi]) {
    const [lo, hi] = rodSpan[pi];
    const knee = (lo + hi) / 2;
    if (p[1] > knee) p[1] = knee + (p[1] - knee) * ((hi + STRETCH[pi] - knee) / (hi - knee));
  }
  return p;
}

const anchors = {};
const bboxes = [];
pieces.forEach((faces, pi) => {
  const map = new Map();
  const pos = [], nor = [], idx = [];
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const vert = (c) => {
    const k = c[0] + '/' + c[2];
    let i = map.get(k);
    if (i !== undefined) return i;
    i = pos.length / 3;
    map.set(k, i);
    const p = adjust(pi, toApp(V[c[0]]));
    const n = turn(pi, N[c[2]] ? nToApp(N[c[2]]) : [0, 1, 0]);
    pos.push(...p);
    nor.push(...n);
    for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], p[j]); mx[j] = Math.max(mx[j], p[j]); }
    return i;
  };
  for (const fi of faces) {
    const f = F[fi].map(vert);
    for (let k = 1; k + 1 < f.length; k++) idx.push(f[0], f[k], f[k + 1]);
  }
  const vCount = pos.length / 3;
  // KHR_mesh_quantization: positions as 16-bit steps across the piece's own
  // bounding box (undone by the node's scale/translation), normals as 8-bit.
  // Half the size of floats, and finer than 0.01mm on the largest piece.
  const ext = mx.map((m, j) => Math.max(1e-6, m - mn[j]));
  const q = new Int16Array(vCount * 4);
  for (let i = 0; i < vCount; i++) for (let j = 0; j < 3; j++) {
    q[i * 4 + j] = Math.round(((pos[i * 3 + j] - mn[j]) / ext[j]) * 65535 - 32768);
  }
  const qn = new Int8Array(vCount * 4);
  for (let i = 0; i < vCount; i++) {
    const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1;
    for (let j = 0; j < 3; j++) qn[i * 4 + j] = Math.round((nor[i * 3 + j] / l) * 127);
  }
  const pv = pushBuffer(q, 34962);
  bufferViews[pv].byteStride = 8;
  const nv = pushBuffer(qn, 34962);
  bufferViews[nv].byteStride = 4;
  const iv = pushBuffer(vCount > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 34963);
  accessors.push({ bufferView: pv, componentType: 5122, count: vCount, type: 'VEC3', min: [-32768, -32768, -32768], max: [32767, 32767, 32767] });
  accessors.push({ bufferView: nv, componentType: 5120, normalized: true, count: vCount, type: 'VEC3' });
  accessors.push({ bufferView: iv, componentType: vCount > 65535 ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
  const a = accessors.length;
  // The texture's left strip is the black body; everything else is plating.
  const wood = pi === BODY || bounds(faces).u < 0.21;
  meshes.push({ primitives: [{ attributes: { POSITION: a - 3, NORMAL: a - 2 }, indices: a - 1, material: wood ? 0 : 1 }] });

  const centre = mn.map((m, j) => (m + mx[j]) / 2);
  const extras = { piece: pi, wood };
  const tag = pieceKey[pi] && pieceKey[pi].key ? pieceKey[pi] : null;
  if (pieceKey[pi] && pieceKey[pi].rest) {
    const ang = Math.atan2(centre[0], centre[2]);
    anchors[pieceKey[pi].rest] = { y: +centre[1].toFixed(4), angle: +(ang * 180 / Math.PI).toFixed(2), r: +Math.hypot(centre[0], centre[2]).toFixed(4) };
  }
  if (tag) {
    extras.key = tag.key;
    extras.role = tag.role;
    if (tag.role === 'touch' && !anchors[tag.key]) {
      // Contact point: the outermost surface of the piece, over its centre.
      const ang = Math.atan2(centre[0], centre[2]);
      let outer = 0;
      for (let i = 0; i < vCount; i++) outer = Math.max(outer, pos[3 * i] * Math.sin(ang) + pos[3 * i + 2] * Math.cos(ang));
      anchors[tag.key] = { y: +centre[1].toFixed(4), angle: +(ang * 180 / Math.PI).toFixed(2), r: +outer.toFixed(4) };
    }
  }
  const scale = ext.map((e) => e / 65535);
  nodes.push({
    name: (tag ? tag.key + '_' + tag.role + '_' : 'piece_') + pi, mesh: meshes.length - 1, extras,
    scale, translation: mn.map((m, j) => m + 32768 * scale[j])
  });
  bboxes.push({ min: mn, max: mx });
});

// Each key turns about the far end of its arm, where the arm meets the rod.
for (const [id, k] of Object.entries(KEYS)) {
  if (!k.arm.length || !anchors[id]) continue;
  const acc = bboxes[k.arm[0]];
  const a = anchors[id];
  const tp = [Math.sin(a.angle * Math.PI / 180) * a.r, a.y, Math.cos(a.angle * Math.PI / 180) * a.r];
  // Arm bounding-box corner farthest from the touch, in the horizontal plane.
  let best = null, bestD = -1;
  for (const x of [acc.min[0], acc.max[0]]) for (const z of [acc.min[2], acc.max[2]]) {
    const d = Math.hypot(x - tp[0], z - tp[2]);
    if (d > bestD) { bestD = d; best = [x, z]; }
  }
  a.pivot = [+best[0].toFixed(4), +best[1].toFixed(4)];
}

const gltf = {
  asset: { version: '2.0', generator: 'convert-reference-clarinet.mjs' },
  extensionsUsed: ['KHR_mesh_quantization'],
  extensionsRequired: ['KHR_mesh_quantization'],
  scene: 0,
  scenes: [{
    nodes: nodes.map((_, i) => i),
    extras: {
      source: 'reference/Clarinet3dmodel.zip',
      height: HEIGHT,
      profileStep: STEP,
      profile: profile.map((r) => +r.toFixed(4)),
      anchors
    }
  }],
  nodes,
  meshes,
  materials: [
    { name: 'wood', pbrMetallicRoughness: { baseColorFactor: [0.05, 0.045, 0.05, 1], metallicFactor: 0.05, roughnessFactor: 0.32 } },
    { name: 'metal', pbrMetallicRoughness: { baseColorFactor: [0.86, 0.87, 0.9, 1], metallicFactor: 1, roughnessFactor: 0.14 } }
  ],
  accessors,
  bufferViews,
  buffers: [{ byteLength: binLen }]
};

const json = Buffer.from(JSON.stringify(gltf));
const jsonPad = Buffer.alloc((4 - (json.length % 4)) % 4, 0x20);
const binBuf = Buffer.concat(bin);
const binPad = Buffer.alloc((4 - (binBuf.length % 4)) % 4);
const total = 12 + 8 + json.length + jsonPad.length + 8 + binBuf.length + binPad.length;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(json.length + jsonPad.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length + binPad.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(join(root, 'assets/clarinet.glb'), Buffer.concat([header, jh, json, jsonPad, bh, binBuf, binPad]));
console.log(`assets/clarinet.glb: ${pieces.length} pieces, ${(total / 1024).toFixed(0)}KB, keys: ${Object.keys(anchors).join(' ')}`);
