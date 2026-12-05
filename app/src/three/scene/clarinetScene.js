/* eslint-disable */
/**
 * Browser-side clarinet renderer.
 *
 * Authored as a plain script body that receives `THREE` from its caller, so it
 * can be inlined into a WebView page without a module loader. Runs inside
 * WKWebView, which gives us real WebGL (unlike expo-gl on the iOS simulator).
 *
 * The instrument shown is the reference model (assets/clarinet.glb, built from
 * reference/Clarinet3dmodel.zip by scripts/convert-reference-clarinet.mjs).
 * A procedural instrument with a full Boehm mechanism is also built; it is
 * split into the five joints plus reed and ligature so the assembly tutorial
 * can pull it apart, and it stands in if the reference model is missing.
 *
 * Keys are addressed by fingering KeyId (src/data/fingerings.ts). Each one has
 * a highlight, a moving mechanism and an anchor the rigged hands aim at.
 *
 * Public API, called from React Native via injectJavaScript:
 *   window.__clarinet.setActiveKeys(['T','L1'])
 *   window.__clarinet.setFraming('full' | 'upper' | 'hero' | 'assembly' | 'keys' | 'mouthpiece')
 *   window.__clarinet.setAutoRotate(true)
 *   window.__clarinet.setAssemblyStep(-1)   // -1 = assembled, 0..6 = tutorial
 *   window.__clarinet.setDemo('cork' | null) // grease being put on a tenon cork
 *   window.__clarinet.setDebug(true)        // key labels and finger targets
 *   window.__clarinet.debugReport()         // fingertip-to-key error, mm
 */

// Grenadilla is nearly black with a brown cast; pure black vanished on the black screens.
var WOOD_COLOR = 0x191416;
// Nickel silver: a touch warmer than chrome.
var METAL_COLOR = 0xe6e4de;
var CORK_COLOR = 0xc09a63;
var ACCENT = new THREE.Color(0xffd23f);
var DIM_COLOR = new THREE.Color(0x0a090c);
var D2R = Math.PI / 180;

/** [radius, y] silhouette, bell rim first, revolved into the body. */
var PROFILE = [
  [0.440, 0.00], [0.500, 0.05], [0.485, 0.12], [0.425, 0.26], [0.355, 0.46],
  [0.305, 0.68], [0.272, 0.92], [0.250, 1.18], [0.236, 1.46], [0.232, 1.62],
  [0.248, 1.72], [0.222, 1.82], [0.218, 3.00], [0.212, 4.45], [0.230, 4.60],
  [0.209, 4.76], [0.207, 6.00], [0.202, 7.32], [0.218, 7.46], [0.200, 7.56],
  [0.232, 7.60], [0.248, 7.95], [0.250, 8.15], [0.236, 8.42], [0.232, 8.55],
  [0.216, 8.60], [0.212, 9.05], [0.199, 9.45], [0.172, 9.85], [0.122, 10.15],
  [0.065, 10.38], [0.0, 10.48]
];
var HEIGHT = 10.48;

/** Joint boundaries along the axis. */
var BELL_TOP = 1.80;
var LOWER_TOP = 4.68;
var UPPER_TOP = 7.56;
var BARREL_TOP = 8.56;

function radiusAt(y) {
  if (y <= PROFILE[0][1]) return PROFILE[0][0];
  for (var i = 1; i < PROFILE.length; i++) {
    var a = PROFILE[i - 1], b = PROFILE[i];
    if (y <= b[1]) {
      var t = b[1] === a[1] ? 0 : (y - a[1]) / (b[1] - a[1]);
      return a[0] + (b[0] - a[0]) * t;
    }
  }
  return PROFILE[PROFILE.length - 1][0];
}

/** Rounded touch-piece outline, extruded outward along +Z. */
function paddleGeometry(w, h, r, depth) {
  var s = new THREE.Shape();
  var x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return new THREE.ExtrudeGeometry(s, {
    depth: depth, bevelEnabled: true, bevelSize: 0.012,
    bevelThickness: 0.012, bevelSegments: 2, curveSegments: 10
  });
}

/** Slice of the body of revolution between two heights, optionally capped. */
function latheSegment(y0, y1, capStart, capEnd) {
  var pts = [];
  if (capStart) pts.push(new THREE.Vector2(0, y0));
  pts.push(new THREE.Vector2(radiusAt(y0), y0));
  for (var i = 0; i < PROFILE.length; i++) {
    var r = PROFILE[i][0], y = PROFILE[i][1];
    if (y > y0 && y < y1) pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(radiusAt(y1), y1));
  if (capEnd) pts.push(new THREE.Vector2(0, y1));
  return new THREE.LatheGeometry(pts, 160);
}

/**
 * Studio lighting painted into a 2D canvas, used as the reflection source.
 *
 * A product-photo setup: tall strip softboxes either side of the camera, a
 * wide overhead bank, and two narrow kickers behind. On a black tube and on
 * silver rods, strips are what draw the long clean highlight that makes the
 * shape read; round blobs only made soft smudges.
 */
function makeEnvTexture() {
  var W = 1024, H = 512;
  var c = document.createElement('canvas');
  c.width = W; c.height = H;
  var g = c.getContext('2d');
  var room = g.createLinearGradient(0, 0, 0, H);
  room.addColorStop(0, '#23262f');
  room.addColorStop(0.5, '#0d0e13');
  room.addColorStop(1, '#040405');
  g.fillStyle = room;
  g.fillRect(0, 0, W, H);

  /** A lit panel with feathered edges. u, v and sizes are fractions of the map. */
  function softbox(u, v, w, h, color, alpha, feather) {
    var x = u * W, y = v * H, bw = w * W, bh = h * H;
    g.save();
    g.globalAlpha = alpha;
    g.shadowColor = color;
    g.shadowBlur = feather;
    g.fillStyle = color;
    g.fillRect(x - bw / 2, y - bh / 2, bw, bh);
    g.restore();
  }
  // The camera looks along -Z, which is the middle of the map (u = 0.5).
  softbox(0.36, 0.42, 0.045, 0.62, '#ffffff', 1.0, 26);   // key strip, camera left
  softbox(0.66, 0.44, 0.030, 0.56, '#eef3ff', 0.85, 22);  // fill strip, camera right
  softbox(0.50, 0.06, 0.50, 0.08, '#ffffff', 0.9, 30);    // overhead bank
  softbox(0.08, 0.40, 0.022, 0.50, '#cfe0ff', 0.9, 18);   // cool kicker, behind right
  softbox(0.92, 0.40, 0.022, 0.50, '#ffd9b8', 0.7, 18);   // warm kicker, behind left
  softbox(0.50, 0.93, 0.60, 0.05, '#3a2a22', 0.8, 30);    // faint floor bounce

  var tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildClarinet() {
  var root = new THREE.Group();

  // One group per separable piece. Reed and ligature ride on the mouthpiece.
  var P = {
    mouthpiece: new THREE.Group(),
    barrel: new THREE.Group(),
    upper: new THREE.Group(),
    lower: new THREE.Group(),
    bell: new THREE.Group()
  };
  var reedGroup = new THREE.Group();
  var ligGroup = new THREE.Group();
  P.mouthpiece.add(reedGroup);
  P.mouthpiece.add(ligGroup);
  Object.keys(P).forEach(function (k) { root.add(P[k]); });

  /** Materials are cloned per part so the tutorial can dim everything else. */
  var partMats = { mouthpiece: [], barrel: [], upper: [], lower: [], bell: [] };

  function makeMats(part) {
    var wood = new THREE.MeshPhysicalMaterial({
      color: WOOD_COLOR, roughness: 0.34, metalness: 0.0,
      clearcoat: 1.0, clearcoatRoughness: 0.14, envMapIntensity: 1.25
    });
    var metal = new THREE.MeshStandardMaterial({
      color: METAL_COLOR, roughness: 0.2, metalness: 1, envMapIntensity: 1.35
    });
    var dark = new THREE.MeshStandardMaterial({
      color: 0x040305, roughness: 0.95, metalness: 0, envMapIntensity: 1
    });
    var cork = new THREE.MeshStandardMaterial({
      color: CORK_COLOR, roughness: 0.92, metalness: 0, envMapIntensity: 1
    });
    // Leather pad seen at the rim of each cup.
    var pad = new THREE.MeshStandardMaterial({
      color: 0xa88458, roughness: 0.85, metalness: 0, envMapIntensity: 0.6
    });
    [wood, metal, dark, cork, pad].forEach(function (m) {
      m.transparent = false;
      m.userData.baseColor = m.color.getHex();
      m.userData.baseEnv = m.envMapIntensity;
      partMats[part].push(m);
    });
    return { wood: wood, metal: metal, dark: dark, cork: cork, pad: pad };
  }

  var M = {
    mouthpiece: makeMats('mouthpiece'),
    barrel: makeMats('barrel'),
    upper: makeMats('upper'),
    lower: makeMats('lower'),
    bell: makeMats('bell')
  };

  function add(part, mesh) { P[part].add(mesh); return mesh; }

  /** Places an object on the body surface at (height, angle around the axis). */
  function mount(part, obj, y, angleDeg, radial) {
    var pivot = new THREE.Group();
    pivot.rotation.y = THREE.MathUtils.degToRad(angleDeg);
    obj.position.set(0, y, radial);
    pivot.add(obj);
    P[part].add(pivot);
    return obj;
  }

  // ---------- bodies ----------
  add('bell', new THREE.Mesh(latheSegment(0, BELL_TOP, false, true), M.bell.wood));
  add('lower', new THREE.Mesh(latheSegment(BELL_TOP, LOWER_TOP, true, true), M.lower.wood));
  add('upper', new THREE.Mesh(latheSegment(LOWER_TOP, UPPER_TOP, true, true), M.upper.wood));
  add('barrel', new THREE.Mesh(latheSegment(UPPER_TOP, BARREL_TOP, true, true), M.barrel.wood));
  add('mouthpiece', new THREE.Mesh(latheSegment(BARREL_TOP, HEIGHT, true, false), M.mouthpiece.wood));

  // Dark interior seen through the bell mouth.
  var bore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.43, 1.5, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x050406, roughness: 0.92, side: THREE.BackSide })
  );
  bore.position.y = 0.72;
  add('bell', bore);

  /** Cork-wrapped tenon, exposed when the joints are pulled apart. */
  function tenon(part, yFrom, yTo, r) {
    var m = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, Math.abs(yTo - yFrom), 40, 1, true),
      M[part].cork
    );
    m.position.y = (yFrom + yTo) / 2;
    add(part, m);
  }
  tenon('lower', 1.46, 1.84, 0.170);
  tenon('upper', 4.34, 4.72, 0.162);
  tenon('upper', UPPER_TOP, 7.92, 0.162);
  tenon('mouthpiece', 8.20, 8.60, 0.155);

  /** Recess that receives the tenon above it. */
  function socket(part, y, r) {
    var m = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.30, 40, 1, true),
      M[part].dark
    );
    m.position.y = y - 0.15;
    add(part, m);
    var disc = new THREE.Mesh(new THREE.CircleGeometry(r, 32), M[part].dark);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = y - 0.30;
    add(part, disc);
  }
  socket('bell', BELL_TOP, 0.178);
  socket('lower', LOWER_TOP, 0.170);
  socket('barrel', BARREL_TOP, 0.162);
  socket('barrel', UPPER_TOP + 0.34, 0.170);

  function band(part, y, r, h) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64, 1, true), M[part].metal);
    m.position.y = y;
    add(part, m);
  }
  band('bell', 1.74, 0.253, 0.15);
  band('lower', 4.61, 0.236, 0.09);
  band('upper', 7.47, 0.224, 0.07);
  band('barrel', 7.63, 0.240, 0.07);
  band('barrel', 8.47, 0.243, 0.07);

  // ---------- mouthpiece: ligature and reed ----------
  var lig = new THREE.Mesh(
    new THREE.CylinderGeometry(0.222, 0.222, 0.24, 64, 1, true),
    M.mouthpiece.metal
  );
  lig.position.y = 9.25;
  ligGroup.add(lig);
  [-0.07, 0.07].forEach(function (dy) {
    var screw = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.05, 12), M.mouthpiece.metal);
    screw.rotation.x = Math.PI / 2;
    // Screws sit on the player's side, over the reed.
    screw.position.set(0, 9.25 + dy, -0.226);
    ligGroup.add(screw);
  });

  // The reed lies against the flat table of the mouthpiece, facing the player,
  // i.e. the same side as the thumb hole and register key — not the front.
  var reed = new THREE.Mesh(
    paddleGeometry(0.16, 0.90, 0.07, 0.014),
    new THREE.MeshPhysicalMaterial({
      color: 0xdcc08a, roughness: 0.55, metalness: 0,
      clearcoat: 0.3, envMapIntensity: 1
    })
  );
  reed.material.userData = { baseColor: 0xdcc08a, baseEnv: 1 };
  partMats.mouthpiece.push(reed.material);
  reed.rotation.y = Math.PI; // face outward on the back side
  reed.position.set(0, 9.62, -0.186);
  reedGroup.add(reed);

  // ---------- keywork ----------
  //
  // A Boehm 17-key / 6-ring mechanism. Every key is built the way the real one
  // is: a ring, pad cup or touch-piece, an arm wrapping round the body to a
  // hinge tube, and that tube turning on a steel rod held off the wood by
  // posts. Each key hangs from a pivot group sitting on its own axle, so
  // pressing it turns the whole key about the axle by a millimetre or so
  // instead of sliding a disc in and out.
  //
  // Angles run round the body: 0 faces the audience, +90 is the player's left,
  // 180 is the thumb side. Heights are the same scene units as PROFILE.
  var HOLE_R = 0.070, RING_R = 0.090, RING_TUBE = 0.0145;
  var ROD_T = 0.0125, TUBE_T = 0.021, POST_R = 0.019;
  /** Rod centre-line above the wood: about 5mm, as on a real instrument. */
  var H_ROD = 0.085;
  var UP = new THREE.Vector3(0, 1, 0);

  var keys = {};     // highlight state per fingering KeyId
  var movers = [];   // every moving key, linked pads included
  var anchors = {};  // where a finger meets each KeyId: {y, angle, lift}

  /** Point at height y, angle a (deg), h above the wood. */
  function V(y, a, h) {
    var r = radiusAt(y) + h, t = a * D2R;
    return new THREE.Vector3(Math.sin(t) * r, y, Math.cos(t) * r);
  }
  function radialN(a) {
    return new THREE.Vector3(Math.sin(a * D2R), 0, Math.cos(a * D2R));
  }
  function tangentN(a) {
    return new THREE.Vector3(Math.cos(a * D2R), 0, -Math.sin(a * D2R));
  }

  /** Bakes a position and an up-axis direction into a geometry. */
  function place(geo, pos, dir) {
    var m = new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())
    );
    m.setPosition(pos);
    geo.applyMatrix4(m);
    return geo;
  }

  function rodGeo(a, b, r, seg) {
    var d = b.clone().sub(a);
    var g = new THREE.CylinderGeometry(r, r, d.length(), seg || 10, 1, false);
    return place(g, a.clone().add(b).multiplyScalar(0.5), d);
  }

  function tubeGeo(points, r, segs) {
    var curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    return new THREE.TubeGeometry(curve, segs || Math.max(10, points.length * 5), r, 8, false);
  }

  /**
   * A path hugging the body: interpolates height, angle and stand-off from one
   * end to the other, with an optional bump so arms can clear what they cross.
   */
  function bodyPath(y0, a0, h0, y1, a1, h1, bump, n) {
    n = n || 10;
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var f = i / n;
      var s = f * f * (3 - 2 * f);
      pts.push(V(y0 + (y1 - y0) * f, a0 + (a1 - a0) * f,
        h0 + (h1 - h0) * s + (bump || 0) * Math.sin(Math.PI * f)));
    }
    return pts;
  }

  /**
   * Flat touch-piece wrapped onto the body: the outline is drawn in unrolled
   * (arc-length, height) space and then bent round the tube, so plates lie on
   * the curve the way a real key's touch does instead of sticking out flat.
   */
  function plateGeo(yc, ac, shape, lift, thick, tiltDeg, dome) {
    var g = new THREE.ExtrudeGeometry(shape, {
      depth: thick, bevelEnabled: true, bevelSize: 0.007,
      bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14
    });
    var tilt = (tiltDeg || 0) * D2R, c = Math.cos(tilt), s = Math.sin(tilt);
    var pos = g.getAttribute('position');
    var rBase = radiusAt(yc) + lift;
    g.computeBoundingBox();
    var bb = g.boundingBox;
    var hw = Math.max(1e-4, (bb.max.x - bb.min.x) / 2), hh = Math.max(1e-4, (bb.max.y - bb.min.y) / 2);
    dome = dome === undefined ? 0.008 : dome;
    for (var i = 0; i < pos.count; i++) {
      var u0 = pos.getX(i), v0 = pos.getY(i), z = pos.getZ(i);
      // Crown the plate slightly so it catches light like a pressed key.
      var q = Math.min(1, (u0 * u0) / (hw * hw) + (v0 * v0) / (hh * hh));
      z += dome * (1 - q);
      var u = u0 * c - v0 * s, v = u0 * s + v0 * c;
      var y = yc + v;
      var r = radiusAt(y) + lift + z;
      var t = (ac * D2R) + u / rBase;
      pos.setXYZ(i, Math.sin(t) * r, y, Math.cos(t) * r);
    }
    g.computeVertexNormals();
    return g;
  }

  function roundRect(w, h, r) {
    var s = new THREE.Shape();
    var x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r);
    s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h);
    s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r);
    s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }

  /**
   * Egg-shaped touch-piece of width w and height h, broad end up (or down
   * with headDown) and tapering to a tail tailW wide — the outline of real
   * spatulas and lever touches.
   */
  function tearShape(w, h, tailW, headDown) {
    var s = new THREE.Shape();
    var k = Math.max(0, Math.min(0.9, 1 - (tailW || w * 0.4) / w)) * (headDown ? -1 : 1);
    var N = 48;
    for (var i = 0; i <= N; i++) {
      var t = (i / N) * Math.PI * 2;
      var y = (h / 2) * Math.cos(t);
      var x = (w / 2) * Math.sin(t) * (1 + k * Math.cos(t)) / (1 + Math.abs(k));
      if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
    }
    return s;
  }

  /** Pad cup: shallow domed shell with a rolled rim, opening towards -Y. */
  function cupGeo(r) {
    var pts = [
      new THREE.Vector2(0.0001, 0.013), new THREE.Vector2(r * 0.55, 0.012),
      new THREE.Vector2(r * 0.85, 0.010), new THREE.Vector2(r * 0.97, 0.006),
      new THREE.Vector2(r, 0.000), new THREE.Vector2(r, -0.010),
      new THREE.Vector2(r * 0.94, -0.012)
    ];
    // Rim first, so the lathe's faces point outward.
    return new THREE.LatheGeometry(pts.reverse(), 32);
  }

  /** Per-key material, so the fingering highlight lights only that key. */
  function ownMetal(part, roughness) {
    var m = M[part].metal.clone();
    if (roughness !== undefined) m.roughness = roughness;
    m.userData = { baseColor: METAL_COLOR, baseEnv: m.envMapIntensity };
    partMats[part].push(m);
    return m;
  }

  // ---- movers ----------------------------------------------------------

  /**
   * A key's moving assembly. Geometry is authored in joint space and dropped
   * in with add(); the group sits on the axle so rotating it turns the key
   * about its real hinge.
   */
  function mover(part, pivot, axis, drivers) {
    var g = new THREE.Group();
    g.position.copy(pivot);
    P[part].add(g);
    var mv = {
      part: part, group: g, pivot: pivot.clone(), axis: axis.clone().normalize(),
      drivers: drivers || [], a0: 0, a1: 0, t: 0, target: 0,
      add: function (mesh) {
        mesh.position.sub(pivot);
        g.add(mesh);
        return mesh;
      }
    };
    movers.push(mv);
    return mv;
  }

  /**
   * Rotation that moves `pt` by `dist` straight towards (dir = 1) or away from
   * (dir = -1) the bore. Measured, not guessed, so every key presses the
   * right way whichever side of its axle the touch is on.
   */
  function travel(mv, pt, dist, dir) {
    var arm = pt.clone().sub(mv.pivot);
    var along = mv.axis.clone().multiplyScalar(arm.dot(mv.axis));
    var lever = arm.clone().sub(along).length();
    if (lever < 1e-4) return 0;
    var v = new THREE.Vector3().crossVectors(mv.axis, arm);
    var inward = new THREE.Vector3(-pt.x, 0, -pt.z).normalize();
    var s = v.dot(inward) >= 0 ? 1 : -1;
    return s * dir * (dist / lever);
  }

  /** Finger-operated key: its touch point dips `dist` when pressed. */
  function pressed(mv, touch, dist) {
    mv.a0 = 0;
    mv.a1 = travel(mv, touch, dist, 1);
  }

  /** Pad worked through linkage: open-standing pads close, closed ones open. */
  function linked(mv, cupPt, openStanding, lift) {
    var open = travel(mv, cupPt, lift, -1);
    mv.a0 = openStanding ? open : 0;
    mv.a1 = openStanding ? 0 : open;
  }

  // ---- static hardware -------------------------------------------------

  /** Pillar with flange foot and the ball head the rod passes through. */
  function post(part, y, a, h) {
    h = h || H_ROD;
    var mat = M[part].metal;
    var n = radialN(a);
    var base = V(y, a, -0.004);
    add(part, new THREE.Mesh(
      place(new THREE.CylinderGeometry(POST_R * 1.75, POST_R * 1.9, 0.010, 18), base.clone().addScaledVector(n, 0.004), n),
      mat));
    add(part, new THREE.Mesh(
      place(new THREE.CylinderGeometry(POST_R * 0.85, POST_R * 1.05, h, 14), base.clone().addScaledVector(n, h / 2 + 0.003), n),
      mat));
    var head = new THREE.Mesh(new THREE.SphereGeometry(POST_R * 1.12, 14, 10), mat);
    head.position.copy(V(y, a, h));
    add(part, head);
  }

  /** Steel axle between two posts, with the slotted screw end showing. */
  function axle(part, a, y0, y1, extraPosts, h) {
    h = h || H_ROD;
    var mat = M[part].metal;
    add(part, new THREE.Mesh(rodGeo(V(y0, a, h), V(y1, a, h), ROD_T), mat));
    post(part, y0, a, h);
    post(part, y1, a, h);
    (extraPosts || []).forEach(function (y) { post(part, y, a, h); });
    var cap = new THREE.Mesh(
      place(new THREE.CylinderGeometry(ROD_T * 1.5, ROD_T * 1.5, 0.010, 12), V(y1 + 0.026, a, h), UP),
      mat);
    add(part, cap);
  }

  /** Axle running round the body (horizontal), for rocker keys. */
  function arcAxle(part, y, a0, a1, h) {
    var mat = M[part].metal;
    add(part, new THREE.Mesh(tubeGeo(bodyPath(y, a0, h, y, a1, h, 0, 8), ROD_T, 16), mat));
    post(part, y, a0, h);
    post(part, y, a1, h);
  }

  /** Open tone hole drilled into the wood. */
  function hole(part, y, a, r) {
    var n = radialN(a);
    add(part, new THREE.Mesh(place(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), V(y, a, -0.006), n), M[part].dark));
    // Undercut lip, so the hole reads as a bore rather than a painted dot.
    add(part, new THREE.Mesh(
      place(new THREE.TorusGeometry(r, 0.006, 8, 36).rotateX(Math.PI / 2), V(y, a, -0.003), n),
      M[part].dark));
  }

  /** Raised wooden chimney a pad seats on, with its hole. */
  function chimney(part, y, a, r) {
    var n = radialN(a);
    add(part, new THREE.Mesh(
      place(new THREE.CylinderGeometry(r, r * 1.04, 0.05, 30, 1, false), V(y, a, -0.008), n),
      M[part].wood));
    add(part, new THREE.Mesh(
      place(new THREE.CircleGeometry(r * 0.72, 28).rotateX(-Math.PI / 2), V(y, a, 0.0175), n),
      M[part].dark));
  }

  // ---- highlight ---------------------------------------------------------

  function registerKey(id, meshes, mv, anchor, glowR, baseColor) {
    var glowMat = new THREE.MeshBasicMaterial({
      color: ACCENT, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    });
    var glow = new THREE.Mesh(new THREE.TorusGeometry(glowR, 0.013, 12, 48), glowMat);
    glow.renderOrder = 10;
    glow.position.copy(V(anchor.y, anchor.angle, (anchor.lift || 0) + 0.045));
    glow.rotation.y = anchor.angle * D2R;
    if (mv) mv.add(glow); else P[anchor.part].add(glow);
    keys[id] = {
      meshes: meshes, glow: glow, t: 0, target: 0,
      baseColor: baseColor === undefined ? METAL_COLOR : baseColor
    };
    anchors[id] = { y: anchor.y, angle: anchor.angle, lift: anchor.lift || 0, part: anchor.part };
  }

  /**
   * Where the fingertip goes for keys worked with another part of the finger.
   * The side keys are pressed with the side of the index near the knuckle, so
   * the tip slides up the front of the joint instead of reaching for them.
   */
  function reachFor(id, spec) {
    var a = anchors[id];
    if (a) a.reach = spec;
  }

  // ---- key builders ----------------------------------------------------

  /**
   * Hinge tube on an axle plus the arm that carries a key out to its working
   * end. `from` is the point the arm leaves the tube at.
   */
  function hinge(mv, part, a, y0, y1, mat) {
    mv.add(new THREE.Mesh(rodGeo(V(y0, a, H_ROD), V(y1, a, H_ROD), TUBE_T, 12), mat || M[part].metal));
  }

  function arm(mv, part, pts, r, mat) {
    mv.add(new THREE.Mesh(tubeGeo(pts, r || 0.0135), mat || M[part].metal));
  }

  /** Boehm ring over an open hole, swinging on the axle at `axleA`. */
  function ringKey(id, part, y, a, axleA, tube) {
    hole(part, y, a, HOLE_R);
    var mv = mover(part, V(y, axleA, H_ROD), UP, [id]);
    var mat = ownMetal(part);
    var ring = mv.add(new THREE.Mesh(
      place(new THREE.TorusGeometry(RING_R, RING_TUBE, 14, 56).rotateX(Math.PI / 2), V(y, a, 0.014), radialN(a)),
      mat));
    var side = axleA > a ? 1 : -1;
    var edgeA = a + side * (RING_R / radiusAt(y)) / D2R;
    arm(mv, part, bodyPath(y, edgeA, 0.014, y, axleA, H_ROD, 0.012, 8), 0.0130);
    hinge(mv, part, axleA, tube ? tube[0] : y - 0.075, tube ? tube[1] : y + 0.075);
    pressed(mv, V(y, a, 0.014), 0.014);
    registerKey(id, [ring], mv, { part: part, y: y, angle: a }, RING_R + 0.024);
    return mv;
  }

  /**
   * Pad cup on a short arm from its hinge tube. Returns the mover so callers
   * can hang more of the key (touch-pieces, bridge tabs) off the same part.
   */
  function cupKey(part, y, a, r, axleA, tube, drivers, mat) {
    chimney(part, y, a, r * 0.80);
    var mv = mover(part, V(y, axleA, H_ROD), UP, drivers);
    var n = radialN(a);
    var lift = 0.026;
    mv.add(new THREE.Mesh(place(cupGeo(r), V(y, a, lift + 0.010), n), mat || M[part].metal));
    mv.add(new THREE.Mesh(
      place(new THREE.CylinderGeometry(r * 0.93, r * 0.93, 0.010, 30), V(y, a, lift + 0.004), n),
      M[part].pad));
    var side = axleA > a ? 1 : -1;
    var edgeA = a + side * (r * 0.9 / radiusAt(y)) / D2R;
    arm(mv, part, bodyPath(y, edgeA, lift + 0.022, y, axleA, H_ROD, 0.010, 8), 0.0145);
    if (tube) hinge(mv, part, axleA, tube[0], tube[1]);
    return { mv: mv, cup: V(y, a, lift + 0.010) };
  }

  /** Pad that is worked by other keys rather than pressed directly. */
  function linkedPad(part, y, a, r, axleA, tube, drivers, openStanding) {
    var k = cupKey(part, y, a, r, axleA, tube, drivers);
    linked(k.mv, k.cup, openStanding, 0.040);
    return k.mv;
  }

  /**
   * Rocker key: a touch-piece below a horizontal pivot and a pad cup above it,
   * so pressing the touch lifts the pad, as the throat A, G# and register keys
   * do.
   */
  function rockerKey(id, part, o) {
    var mat = ownMetal(part, 0.24);
    var pivotA = o.pivotA === undefined ? o.cupA : o.pivotA;
    var mv = mover(part, V(o.pivotY, pivotA, H_ROD), tangentN(pivotA), [id]);
    arcAxle(part, o.pivotY, o.post0, o.post1, H_ROD);
    // Hinge sleeve riding the arc axle.
    mv.add(new THREE.Mesh(tubeGeo(bodyPath(o.pivotY, o.post0 + 4, H_ROD, o.pivotY, o.post1 - 4, H_ROD, 0, 6), TUBE_T, 12), M[part].metal));
    var touch = mv.add(new THREE.Mesh(
      plateGeo(o.touchY, o.touchA, tearShape(o.touchW, o.touchH, o.touchW * 0.42, !o.headUp), o.touchLift, 0.016, o.tilt),
      mat));
    // Arm from the touch's tail up over the pivot to the cup.
    var startY = o.touchY + o.touchH * 0.38;
    arm(mv, part, [
      V(startY, o.touchA, o.touchLift + 0.010),
      V((startY + o.pivotY) / 2, (o.touchA + pivotA) / 2, H_ROD * 0.8),
      V(o.pivotY, pivotA, H_ROD + 0.004),
      V((o.pivotY + o.cupY) / 2, (pivotA + o.cupA) / 2, H_ROD * 0.7),
      V(o.cupY - o.cupR * 0.7, o.cupA, 0.046)
    ], 0.0145);
    var n = radialN(o.cupA);
    chimney(part, o.cupY, o.cupA, o.cupR * 0.8);
    mv.add(new THREE.Mesh(place(cupGeo(o.cupR), V(o.cupY, o.cupA, 0.036), n), M[part].metal));
    mv.add(new THREE.Mesh(
      place(new THREE.CylinderGeometry(o.cupR * 0.93, o.cupR * 0.93, 0.010, 30), V(o.cupY, o.cupA, 0.030), n),
      M[part].pad));
    var tp = V(o.touchY, o.touchA, o.touchLift);
    pressed(mv, tp, 0.026);
    registerKey(id, [touch], mv, { part: part, y: o.touchY, angle: o.touchA, lift: o.touchLift + 0.016 }, Math.max(o.touchW, o.touchH * 0.6) * 0.62);
    return mv;
  }

  /**
   * Long key on a vertical axle: touch-piece at one end, pad at the other, on
   * opposite sides of the rod so pressing the touch lifts the pad. Trill keys
   * and the little-finger keys are built like this.
   */
  function leverKey(id, part, o) {
    var mat = ownMetal(part, 0.24);
    var y0 = Math.min(o.touchY, o.padY === undefined ? o.touchY : o.padY);
    var y1 = Math.max(o.touchY, o.padY === undefined ? o.touchY : o.padY);
    var mv = mover(part, V(o.touchY, o.rodA, H_ROD), UP, [id]);
    hinge(mv, part, o.rodA, y0 - 0.05, y1 + 0.05);
    var shape = o.shape || roundRect(o.w, o.h, Math.min(o.w, o.h) * 0.45);
    var plate = mv.add(new THREE.Mesh(plateGeo(o.touchY, o.touchA, shape, o.lift, 0.018, o.tilt), mat));
    // Neck from the plate's edge round to the tube.
    var side = o.rodA > o.touchA ? 1 : -1;
    var edgeA = o.touchA + side * (o.w * 0.35 / (radiusAt(o.touchY) + o.lift)) / D2R;
    arm(mv, part, bodyPath(o.touchY, edgeA, o.lift + 0.010, o.touchY, o.rodA, H_ROD, o.armBump || 0.02, 8), 0.0150);
    if (o.padY !== undefined) {
      var pside = o.padA > o.rodA ? 1 : -1;
      chimney(part, o.padY, o.padA, o.padR * 0.8);
      var n = radialN(o.padA);
      mv.add(new THREE.Mesh(place(cupGeo(o.padR), V(o.padY, o.padA, 0.036), n), M[part].metal));
      mv.add(new THREE.Mesh(
        place(new THREE.CylinderGeometry(o.padR * 0.93, o.padR * 0.93, 0.010, 30), V(o.padY, o.padA, 0.030), n),
        M[part].pad));
      var cupEdge = o.padA - pside * (o.padR * 0.9 / radiusAt(o.padY)) / D2R;
      arm(mv, part, bodyPath(o.padY, o.rodA, H_ROD, o.padY, cupEdge, 0.048, 0.010, 8), 0.0145);
    }
    if (o.roller) {
      // Roller across the plate edge the little finger slides over.
      var ry = o.touchY + o.roller * o.h * 0.5;
      mv.add(new THREE.Mesh(
        place(new THREE.CylinderGeometry(0.019, 0.019, o.w * 0.78, 16), V(ry, o.touchA, o.lift + 0.024), tangentN(o.touchA)),
        M[part].metal));
    }
    pressed(mv, V(o.touchY, o.touchA, o.lift), o.travel || 0.03);
    registerKey(id, [plate], mv, { part: part, y: o.touchY, angle: o.touchA, lift: o.lift + 0.018 }, Math.max(o.w, o.h) * 0.62);
    return mv;
  }

  // =====================================================================
  // Upper joint (LOWER_TOP .. UPPER_TOP)
  // =====================================================================

  // Left-hand rings on one axle on the player's right. L2 has no ring on a
  // 17/6 Boehm instrument — six rings: thumb, L1, L3, R1-R3.
  var L_AXLE = -30;
  axle('upper', L_AXLE, 4.86, 7.00, [6.10]);
  ringKey('L1', 'upper', 6.78, 0, L_AXLE);
  var L3 = ringKey('L3', 'upper', 5.66, 0, L_AXLE, [4.90, 5.74]);

  // Plain L2 hole. Its rim takes the highlight instead of a ring.
  (function () {
    var y = 6.22;
    hole('upper', y, 0, HOLE_R * 0.92);
    var rimMat = M.upper.wood.clone();
    rimMat.userData = { baseColor: WOOD_COLOR, baseEnv: rimMat.envMapIntensity };
    partMats.upper.push(rimMat);
    var rim = add('upper', new THREE.Mesh(
      place(new THREE.TorusGeometry(HOLE_R * 0.98, 0.010, 10, 40).rotateX(Math.PI / 2), V(y, 0, 0.002), radialN(0)),
      rimMat));
    registerKey('L2', [rim], null, { part: 'upper', y: y, angle: 0 }, RING_R + 0.024, WOOD_COLOR);
  })();

  // Sliver key: small vent between L1 and L2, closed by the L1 ring.
  linkedPad('upper', 6.50, -11, 0.056, L_AXLE, [6.44, 6.57], ['L1'], true);

  // Bridge, upper half: a tab off the bottom of the L3 tube that overhangs
  // the tenon and presses the lower joint's tab when the ring goes down.
  arm(L3, 'upper', [V(4.90, L_AXLE, H_ROD), V(4.80, L_AXLE, H_ROD + 0.022), V(4.73, L_AXLE, H_ROD + 0.030)], 0.016);
  L3.add(new THREE.Mesh(plateGeo(4.71, L_AXLE, roundRect(0.075, 0.075, 0.03), H_ROD + 0.026, 0.014), M.upper.metal));

  // Thumb ring on the back, its short axle off to the player's right.
  axle('upper', 204, 6.84, 7.06);
  ringKey('T', 'upper', 6.95, 180, 204);

  // Register key: touch above and beside the thumb ring, rocking on a pivot
  // so the pad on the back of the joint opens.
  rockerKey('REG', 'upper', {
    touchY: 7.15, touchA: 158, touchW: 0.076, touchH: 0.26, touchLift: 0.022, tilt: -8, headUp: false,
    pivotY: 7.28, pivotA: 176, post0: 156, post1: 196,
    cupY: 7.37, cupA: 188, cupR: 0.056
  });

  // Throat A: teardrop touch above L1, pad on the top of the joint.
  rockerKey('ThA', 'upper', {
    touchY: 7.06, touchA: 1, touchW: 0.084, touchH: 0.17, touchLift: 0.024, tilt: 0, headUp: false,
    pivotY: 7.24, pivotA: -5, post0: -21, post1: 9,
    cupY: 7.365, cupA: -8, cupR: 0.056
  });

  // G#: beside the A, rolled onto by the side of the index finger.
  rockerKey('ThGs', 'upper', {
    touchY: 7.00, touchA: 25, touchW: 0.072, touchH: 0.15, touchLift: 0.022, tilt: 6, headUp: false,
    pivotY: 7.19, pivotA: 36, post0: 22, post1: 50,
    cupY: 7.33, cupA: 44, cupR: 0.056
  });

  // Four side (trill) keys on the player's right: touches stacked where the
  // right index finger reaches up, each on its own long tube running to a
  // pad high up the joint. The lowest is the side E♭/B♭ key ("4" on WFG).
  var TRILL = [
    { id: 'TR1', rodA: -66, touchY: 5.37, padY: 7.10, padA: -92 },
    { id: 'TR2', rodA: -77, touchY: 5.19, padY: 6.86, padA: -103 },
    { id: 'TR3', rodA: -88, touchY: 5.01, padY: 6.38, padA: -114 },
    { id: 'RS4', rodA: -99, touchY: 4.83, padY: 6.08, padA: -125 }
  ];
  TRILL.forEach(function (t, i) {
    axle('upper', t.rodA, t.touchY - 0.10, t.padY + 0.10);
    leverKey(t.id, 'upper', {
      rodA: t.rodA, touchY: t.touchY, touchA: -53, lift: 0.050,
      w: 0.064, h: 0.120, tilt: 0, armBump: 0.035 + i * 0.012,
      shape: roundRect(0.064, 0.120, 0.030),
      padY: t.padY, padA: t.padA, padR: 0.062, travel: 0.026
    });
  });
  reachFor('RS4', { y: 4.56, angle: -6, lift: 0.04 });

  // Left little-finger cluster: E/B and F/C on the inner column with a roller
  // between them, F#/C# and A♭/E♭ outboard. E and F run on long tubes down to
  // the joint's foot, where the lower joint carries them on to their pads.
  axle('upper', 64, 4.80, 5.30);
  axle('upper', 76, 4.80, 5.10);
  axle('upper', 76, 5.16, 5.70);
  axle('upper', 88, 4.90, 5.48);
  leverKey('LpE', 'upper', {
    rodA: 64, touchY: 5.20, touchA: 37, lift: 0.070, w: 0.088, h: 0.15, tilt: -6,
    shape: tearShape(0.088, 0.15, 0.05, false), roller: -1, travel: 0.03
  });
  hinge(movers[movers.length - 1], 'upper', 64, 4.82, 5.12);
  leverKey('LpF', 'upper', {
    rodA: 76, touchY: 4.97, touchA: 37, lift: 0.070, w: 0.088, h: 0.15, tilt: 6,
    shape: tearShape(0.088, 0.15, 0.05, true), armBump: 0.05, travel: 0.03
  });
  hinge(movers[movers.length - 1], 'upper', 76, 4.82, 4.94);
  leverKey('LpFs', 'upper', {
    rodA: 76, touchY: 5.22, touchA: 56, lift: 0.070, w: 0.080, h: 0.14, tilt: 8,
    shape: tearShape(0.080, 0.14, 0.05, false),
    padY: 5.60, padA: 100, padR: 0.060, travel: 0.03
  });
  leverKey('LpGs', 'upper', {
    rodA: 88, touchY: 4.99, touchA: 56, lift: 0.070, w: 0.080, h: 0.14, tilt: -8,
    shape: tearShape(0.080, 0.14, 0.05, true),
    padY: 5.36, padA: 114, padR: 0.060, travel: 0.03
  });

  // =====================================================================
  // Lower joint (BELL_TOP .. LOWER_TOP)
  // =====================================================================

  var R_AXLE = -30;
  axle('lower', R_AXLE, 2.90, 4.58, [3.35, 3.93]);
  ringKey('R1', 'lower', 4.22, 0, R_AXLE);
  ringKey('R2', 'lower', 3.64, 0, R_AXLE);
  ringKey('R3', 'lower', 3.06, 0, R_AXLE);

  // Vent pad at the top of the joint, closed through the bridge by L3. Its
  // tube carries the lower bridge tab, which sits under the upper one.
  var vent = linkedPad('lower', 4.43, 22, 0.058, R_AXLE, [4.33, 4.54], ['L3'], true);
  arm(vent, 'lower', [V(4.54, R_AXLE, H_ROD), V(4.60, R_AXLE, H_ROD + 0.004), V(4.645, R_AXLE, H_ROD + 0.006)], 0.015);
  vent.add(new THREE.Mesh(plateGeo(4.655, R_AXLE, roundRect(0.065, 0.040, 0.018), H_ROD - 0.004, 0.012), M.lower.metal));

  // Low E/B and F/C pads at the foot, hinged on long tubes up the player's
  // left that meet the left little-finger keys across the tenon.
  axle('lower', 64, 1.96, 4.60, [3.20]);
  axle('lower', 76, 2.38, 4.60, [3.50]);
  var padE = cupKey('lower', 2.10, 14, 0.112, 64, [2.02, 4.56], ['LpE', 'RpE']);
  linked(padE.mv, padE.cup, true, 0.042);
  var padF = cupKey('lower', 2.50, 14, 0.100, 76, [2.44, 4.56], ['LpF', 'RpF']);
  linked(padF.mv, padF.cup, true, 0.040);

  // F#/C# and A♭/E♭ pads on the player's right.
  axle('lower', -114, 2.30, 2.58);
  linkedPad('lower', 2.44, -95, 0.072, -114, [2.34, 2.54], ['RpFs', 'LpFs'], true);
  axle('lower', -106, 2.86, 3.14);
  linkedPad('lower', 3.00, -86, 0.066, -106, [2.90, 3.10], ['RpGs'], false);

  // Right little-finger cluster: E/B over F/C inboard on a front axle,
  // F#/C# over A♭/E♭ outboard on a side axle, rollers on the inner pair.
  axle('lower', -20, 2.38, 2.86);
  axle('lower', -72, 2.40, 2.86);
  leverKey('RpE', 'lower', {
    rodA: -20, touchY: 2.72, touchA: -39, lift: 0.070, w: 0.088, h: 0.15, tilt: 6,
    shape: tearShape(0.088, 0.15, 0.05, false), roller: -1, travel: 0.03
  });
  leverKey('RpF', 'lower', {
    rodA: -20, touchY: 2.49, touchA: -39, lift: 0.070, w: 0.088, h: 0.15, tilt: -6,
    shape: tearShape(0.088, 0.15, 0.05, true), travel: 0.03
  });
  leverKey('RpFs', 'lower', {
    rodA: -72, touchY: 2.74, touchA: -58, lift: 0.070, w: 0.080, h: 0.14, tilt: -8,
    shape: tearShape(0.080, 0.14, 0.05, false), travel: 0.03
  });
  leverKey('RpGs', 'lower', {
    rodA: -72, touchY: 2.51, touchA: -58, lift: 0.070, w: 0.080, h: 0.14, tilt: 8,
    shape: tearShape(0.080, 0.14, 0.05, true), travel: 0.03
  });

  // Thumb rest, on the player's side: screwed base plate and the hook.
  add('lower', new THREE.Mesh(plateGeo(3.50, 180, roundRect(0.13, 0.20, 0.05), 0.0, 0.018), M.lower.metal));
  [3.43, 3.57].forEach(function (y) {
    add('lower', new THREE.Mesh(
      place(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12), V(y, 180, 0.024), radialN(180)),
      M.lower.dark));
  });
  var hook = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.017, 12, 28, Math.PI), M.lower.metal);
  hook.rotation.z = Math.PI;
  mount('lower', hook, 3.42, 180, radiusAt(3.42) + 0.078);

  var hands = buildHands();
  hands.root.visible = false;
  root.add(hands.root);

  var rigged = null;

  /** Swaps the procedural hands for the rigged mesh once it has loaded. */
  function attachRiggedHands(built) {
    rigged = built;
    var group = new THREE.Group();
    group.add(built.left.root, built.right.root);
    group.visible = hands.root.visible;
    rigged.group = group;
    root.add(group);
    hands.root.visible = false;
    rigged.left.setAnchors(currentAnchors());
    rigged.right.setAnchors(currentAnchors());
    rigged.left.setActiveKeys(lastKeys);
    rigged.right.setActiveKeys(lastKeys);
  }

  var lastKeys = [];

  function setActiveKeys(list) {
    var on = {};
    (list || []).forEach(function (k) { on[k] = true; });
    Object.keys(keys).forEach(function (id) { keys[id].target = on[id] ? 1 : 0; });
    movers.concat(ref ? ref.movers : []).forEach(function (mv) {
      mv.target = mv.drivers.some(function (d) { return on[d]; }) ? 1 : 0;
    });
    if (ref) Object.keys(ref.keys).forEach(function (id) { ref.keys[id].target = on[id] ? 1 : 0; });
    lastKeys = list || [];
    hands.setActiveKeys(lastKeys);
    if (rigged) {
      rigged.left.setActiveKeys(lastKeys);
      rigged.right.setActiveKeys(lastKeys);
    }
  }

  // ---------- reference model ----------
  //
  // assets/clarinet.glb is built in Blender by scripts/blender/build_clarinet.py
  // in this model's own frame, one node per piece, with fingering keys tagged
  // and the key layout in the scene's extras. When present it is
  // the instrument everywhere except the assembly tutorial, which needs the
  // procedural joints that come apart.
  var ref = null;

  function profileRadius(profile, step) {
    return function (y) {
      var f = y / step, i = Math.floor(f);
      if (i <= 0) return profile[0];
      if (i >= profile.length - 1) return profile[profile.length - 1];
      return profile[i] + (profile[i + 1] - profile[i]) * (f - i);
    };
  }

  function useReference(gltfScene) {
    var meta = gltfScene.userData || {};
    if (!meta.anchors || !meta.profile) throw new Error('clarinet.glb has no layout data');
    var rad = profileRadius(meta.profile, meta.profileStep);
    var group = new THREE.Group();

    // Same finishes as the procedural instrument: lacquered grenadilla and
    // bright nickel-silver, replacing the model's flat grey texture.
    var wood = new THREE.MeshPhysicalMaterial({
      color: WOOD_COLOR, roughness: 0.34, metalness: 0.0,
      clearcoat: 1.0, clearcoatRoughness: 0.14, envMapIntensity: 1.25
    });
    var metal = new THREE.MeshStandardMaterial({
      color: METAL_COLOR, roughness: 0.2, metalness: 1, envMapIntensity: 1.35
    });

    // A black synthetic reed, as on the instrument this model follows, and
    // brown leather under the cups.
    var reed = new THREE.MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.5, metalness: 0, envMapIntensity: 0.8 });
    var pad = new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.72, metalness: 0 });

    var meshes = [];
    gltfScene.traverse(function (n) { if (n.isMesh) meshes.push(n); });
    var byKey = {};
    // Pieces that are not keys (bands, ligature, thumb rest...), with their
    // height, so a variant can drop the ones on a joint it replaces.
    var loose = [];
    meshes.forEach(function (n) {
      var ex = n.userData || {};
      n.material = ex.finish === 'reed' ? reed : ex.finish === 'pad' ? pad : ex.wood ? wood : metal;
      if (!ex.wood && !ex.key) {
        var c = new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3());
        loose.push({ mesh: n, y: c.y });
      }
      if (ex.key) {
        var k = byKey[ex.key] = byKey[ex.key] || { touch: [], arm: [] };
        k[ex.role === 'arm' ? 'arm' : 'touch'].push(n);
      }
      group.add(n);
    });

    var rKeys = {}, rMovers = [], rAnchors = {};
    Object.keys(byKey).forEach(function (id) {
      var a = meta.anchors[id];
      if (!a) return;
      var k = byKey[id];
      var n = radialN(a.angle);
      var touch = n.clone().multiplyScalar(a.r).setY(a.y);
      var g = new THREE.Group();
      group.add(g);
      var mv = { group: g, axis: UP.clone(), drivers: [id], a0: 0, a1: 0, t: 0, target: 0 };
      if (a.pivot) {
        // Turns about its rod, found at the far end of its arm.
        mv.pivot = new THREE.Vector3(a.pivot[0], a.y, a.pivot[1]);
        pressed(mv, touch, 0.016);
      } else {
        // Levers whose rod is not a separate piece dip straight in.
        mv.pivot = new THREE.Vector3();
        mv.slide = n.clone().multiplyScalar(-0.018);
      }
      g.position.copy(mv.pivot);
      var lit = [];
      k.touch.concat(k.arm).forEach(function (m) {
        if (k.touch.indexOf(m) >= 0) {
          m.material = metal.clone();
          lit.push(m);
        }
        m.position.sub(mv.pivot);
        g.add(m);
      });
      rMovers.push(mv);

      var size = new THREE.Box3().setFromObject(k.touch[0]).getSize(new THREE.Vector3());
      var glowR = Math.min(0.2, Math.max(0.07, Math.max(size.y, Math.hypot(size.x, size.z)) * 0.55));
      var glow = new THREE.Mesh(new THREE.TorusGeometry(glowR, 0.014, 12, 48), new THREE.MeshBasicMaterial({
        color: ACCENT, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
      }));
      glow.renderOrder = 10;
      glow.position.copy(n.clone().multiplyScalar(a.r + 0.03).setY(a.y)).sub(mv.pivot);
      glow.rotation.y = a.angle * D2R;
      g.add(glow);
      rKeys[id] = { meshes: lit, glow: glow, t: 0, target: 0, baseColor: METAL_COLOR };
      rAnchors[id] = { y: a.y, angle: a.angle, lift: a.r - rad(a.y), group: group };
      // Keys worked with the side of a finger say where its tip goes instead.
      if (a.reach) rAnchors[id].reach = { y: a.reach.y, angle: a.reach.angle, lift: a.reach.r - rad(a.reach.y) };
    });
    if (meta.anchors.thumbRest) {
      var tr = meta.anchors.thumbRest;
      rAnchors.thumbRest = { y: tr.y, angle: tr.angle, lift: tr.r - rad(tr.y), group: group };
    }

    function home(id) { return rAnchors[id]; }
    function middle(ids) {
      var list = ids.map(home).filter(Boolean);
      var y = 0, ang = 0, lift = 0;
      list.forEach(function (a) { y += a.y; ang += a.angle; lift += a.lift; });
      return { y: y / list.length, angle: ang / list.length, lift: lift / list.length };
    }
    var layout = {
      radiusAt: rad,
      holes: {
        left: {
          index: home('L1'), middle: home('L2'), ring: home('L3'),
          // Rests on the lever just below L3; the E/F/F# spatulas sit far
          // lower on this model and are stretched to when used.
          pinky: home('LpGs') || middle(['LpE', 'LpF']),
          thumb: home('T')
        },
        right: {
          index: home('R1'), middle: home('R2'), ring: home('R3'),
          pinky: middle(['RpE', 'RpF', 'RpFs', 'RpGs']),
          // The thumb sits under the rest, not on it.
          thumb: rAnchors.thumbRest
            ? { y: rAnchors.thumbRest.y - 0.12, angle: rAnchors.thumbRest.angle, lift: 0.02 }
            : { y: 3.5, angle: 180, lift: 0.02 }
        }
      }
    };

    root.add(group);
    ref = { group: group, keys: rKeys, movers: rMovers, anchors: rAnchors, layout: layout, wood: wood, loose: loose,
            joints: meta.joints && meta.joints.bell && meta.joints.upper ? meta.joints : null };
    setBodyCut(bodyCut);
    showReference(true);
    setActiveKeys(lastKeys);
    return layout;
  }

  /** Swaps between the reference model and the procedural, separable one. */
  function showReference(on) {
    if (!ref) on = false;
    if (ref) ref.group.visible = on;
    Object.keys(P).forEach(function (k) { P[k].visible = !on; });
  }

  function currentAnchors() { return ref && ref.group.visible ? ref.anchors : anchors; }

  /**
   * Keeps only the body between two heights (the bass clarinet swaps the
   * barrel, mouthpiece and bell for its own). `cut` is null for the whole
   * instrument, or { planes, low, high }: the planes clip the one-piece wooden
   * body, and loose metal pieces outside the range are hidden.
   */
  var bodyCut = null;
  function setBodyCut(cut) {
    bodyCut = cut;
    if (!ref) return;
    ref.wood.clippingPlanes = cut ? cut.planes : null;
    ref.wood.needsUpdate = true;
    ref.loose.forEach(function (l) { l.mesh.visible = !cut || (l.y > cut.low && l.y < cut.high); });
  }

  // ---------- debug overlay ----------
  //
  // Key anchors (cyan, labelled), axle pivots (orange) and a line from each
  // fingertip to the point it is aiming at. Off in production; switched on
  // with window.__clarinet.setDebug(true).
  var debug = null;

  function label(text) {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 40;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(10,20,30,0.78)';
    g.fillRect(0, 0, 128, 40);
    g.fillStyle = '#7ff3ff';
    g.font = 'bold 26px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 64, 21);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), depthTest: false, transparent: true
    }));
    sp.scale.set(0.24, 0.075, 1);
    sp.renderOrder = 21;
    return sp;
  }

  function buildDebug() {
    var dot = new THREE.SphereGeometry(0.018, 10, 8);
    var anchorMat = new THREE.MeshBasicMaterial({ color: 0x22e5ff, depthTest: false });
    var pivotMat = new THREE.MeshBasicMaterial({ color: 0xff8a1f, depthTest: false });
    var made = [];
    var set = currentAnchors();
    var rad = ref && set === ref.anchors ? ref.layout.radiusAt : radiusAt;
    function at(a, h) {
      var r = rad(a.y) + h, t = a.angle * D2R;
      return new THREE.Vector3(Math.sin(t) * r, a.y, Math.cos(t) * r);
    }
    Object.keys(set).forEach(function (id) {
      var a = set[id];
      var m = new THREE.Mesh(dot, anchorMat);
      m.position.copy(at(a, a.lift));
      m.renderOrder = 20;
      var l = label(id);
      l.position.copy(at(a, a.lift + 0.16));
      var host = a.group || P[a.part];
      host.add(m, l);
      made.push(m, l);
    });
    (set === anchors ? movers : ref.movers).forEach(function (mv) {
      var m = new THREE.Mesh(dot, pivotMat);
      m.scale.setScalar(0.7);
      m.renderOrder = 20;
      mv.group.parent.add(m);
      m.position.copy(mv.pivot);
      made.push(m);
    });
    var lines = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(10 * 2 * 3), 3)),
      new THREE.LineBasicMaterial({ color: 0xff2d6f, depthTest: false })
    );
    lines.renderOrder = 22;
    lines.frustumCulled = false;
    root.add(lines);
    made.push(lines);
    return { objects: made, lines: lines };
  }

  var _dw = new THREE.Vector3();
  function updateDebugLines() {
    if (!debug || !rigged) return;
    var pos = debug.lines.geometry.getAttribute('position');
    var i = 0;
    [rigged.left, rigged.right].forEach(function (h) {
      h.fingers.forEach(function (f) {
        if (!f.goalWorld || i >= pos.count) return;
        f.tip.updateWorldMatrix(true, false);
        _dw.setFromMatrixPosition(f.tip.matrixWorld);
        root.worldToLocal(_dw);
        pos.setXYZ(i++, _dw.x, _dw.y, _dw.z);
        _dw.copy(f.goalWorld);
        root.worldToLocal(_dw);
        pos.setXYZ(i++, _dw.x, _dw.y, _dw.z);
      });
    });
    debug.lines.geometry.setDrawRange(0, i);
    pos.needsUpdate = true;
  }

  function setDebug(on) {
    if (on && !debug) debug = buildDebug();
    if (!on && debug) {
      debug.objects.forEach(function (o) { if (o.parent) o.parent.remove(o); });
      debug = null;
    }
  }

  /** Fingertip-to-target distance per finger, in millimetres. */
  function debugReport() {
    var out = [];
    if (!rigged) return out;
    var mm = 660 / HEIGHT;
    var bodyR = ref && ref.group.visible ? ref.layout.radiusAt : radiusAt;
    [['left', rigged.left], ['right', rigged.right]].forEach(function (pair) {
      pair[1].fingers.forEach(function (f) {
        if (!f.goalWorld) return;
        pair[1].effector(f, _dw);
        var a = root.worldToLocal(_dw.clone());
        var b = root.worldToLocal(f.goalWorld.clone());
        out.push({
          hand: pair[0], finger: f.name, pressed: f.target === 1, t: +f.t.toFixed(2),
          aim: f.aim ? 'key' : 'home', key: f.aimId || null, errorMm: +(a.distanceTo(b) * mm).toFixed(1),
          // Tip height over the wood; negative means it is inside the body.
          clearMm: +((Math.hypot(a.x, a.z) - bodyR(a.y)) * mm).toFixed(1),
          tip: { y: +a.y.toFixed(3), angle: +(Math.atan2(a.x, a.z) / D2R).toFixed(1) },
          // Joint chain base -> tip as [y, angle, height over the wood].
          chain: f.bones.concat([f.tip]).map(function (b) {
            b.updateWorldMatrix(true, false);
            var p = root.worldToLocal(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
            return [+p.y.toFixed(3), +(Math.atan2(p.x, p.z) / D2R).toFixed(1), +((Math.hypot(p.x, p.z) - bodyR(p.y)) * mm).toFixed(1)];
          })
        });
      });
    });
    return out;
  }

  // ---------- assembly ----------
  // Where each piece sits when the instrument is taken apart.
  var OFF = { mouthpiece: 2.3, barrel: 1.25, upper: 0, lower: -1.35, bell: -2.7 };
  var REED_OUT = { y: 0.85, z: -0.55 };
  var LIG_OUT = { y: 0.55 };

  var current = { mouthpiece: 0, barrel: 0, upper: 0, lower: 0, bell: 0, reed: 0, lig: 0 };
  var target = { mouthpiece: 0, barrel: 0, upper: 0, lower: 0, bell: 0, reed: 0, lig: 0 };
  var focusTarget = {};
  var focusCurrent = {};
  Object.keys(P).forEach(function (k) { focusTarget[k] = 1; focusCurrent[k] = 1; });

  var STEP_FOCUS = [null, 'mouthpiece', 'bell', 'lower', 'barrel', 'mouthpiece', null];

  function setAssemblyStep(step) {
    assemblyStepNow = step === null || step === undefined ? -1 : step;
    setAssemblyStepInner(step);
    if (demo.on) showDemoPieces();
  }

  function setAssemblyStepInner(step) {
    if (step === null || step === undefined || step < 0) {
      target.mouthpiece = 0; target.barrel = 0; target.lower = 0; target.bell = 0;
      target.reed = 0; target.lig = 0;
      Object.keys(P).forEach(function (k) { focusTarget[k] = 1; });
      showReference(true);
      hands.root.visible = handsWanted && !rigged;
      if (rigged) rigged.group.visible = handsWanted;
      return;
    }
    // Only the procedural build comes apart.
    showReference(false);
    target.mouthpiece = OFF.mouthpiece;
    target.barrel = OFF.barrel;
    target.lower = OFF.lower;
    target.bell = OFF.bell;
    target.reed = 1;
    target.lig = 1;
    if (step >= 1) { target.reed = 0; target.lig = 0; }
    if (step >= 2) { target.bell = OFF.lower; }
    if (step >= 3) { target.lower = 0; target.bell = 0; }
    if (step >= 4) { target.barrel = 0; }
    if (step >= 5) { target.mouthpiece = 0; }

    var focus = STEP_FOCUS[Math.min(step, STEP_FOCUS.length - 1)];
    Object.keys(P).forEach(function (k) {
      focusTarget[k] = focus === null || focus === k ? 1 : 0.28;
    });

    // Taking the instrument apart with hands still gripping it looks wrong.
    hands.root.visible = false;
    if (rigged) rigged.group.visible = false;
  }

  var handsWanted = false;

  function setHands(on) {
    handsWanted = !!on;
    // The cork demo shows one joint on its own; hands come back after it.
    if (demo && demo.on) return;
    if (rigged) {
      rigged.group.visible = handsWanted;
      hands.root.visible = false;
    } else {
      hands.root.visible = handsWanted;
    }
  }

  // ---------- cork grease demo ----------
  //
  // The guide's "cork grease" step: one joint alone, close on its lower tenon
  // cork, and a lipstick-style tube of grease (the usual kind — twist up a few
  // millimetres, draw a ring round the cork, then smooth it in). The tube
  // touches the cork and rides up and down while the joint turns a full
  // circle; a glossy layer follows exactly where it has been; the tube leaves,
  // the grease shines as if rubbed in, fades, and it all begins again.

  var assemblyStepNow = -1;
  var CORK_Y = 4.53, CORK_H = 0.38, CORK_R = 0.162;
  /** The tube comes in from the right and a little towards the viewer. */
  var TUBE_YAW = 35 * D2R;
  /** Where the tube touches, as a CylinderGeometry theta (from +z towards +x). */
  var CONTACT_THETA = Math.PI / 2 - TUBE_YAW;
  var TUBE_TIP = 0.835;
  var DEMO_LOOP = 7.5;
  var demo = { on: false, t: 0, spin: 0, spin0: 0, painted: -1, group: null, tube: null, coat: null, coatMat: null };

  function labelTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    var g = c.getContext('2d');
    g.fillStyle = '#f4f2ec';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#1d4fa8';
    g.font = '800 44px Helvetica, Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('CORK GREASE', 22, 50);
    g.fillRect(0, 6, c.width, 5);
    g.fillRect(0, c.height - 11, c.width, 5);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /** A lipstick-style tube, built along +y with the grease stick at the top. */
  function buildGreaseTube() {
    var tube = new THREE.Group();
    var body = new THREE.MeshPhysicalMaterial({ color: 0x1d4fa8, roughness: 0.28, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    var white = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.35 });
    var ring = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.3, metalness: 0.8 });
    var grease = new THREE.MeshPhysicalMaterial({ color: 0xf3e9d2, roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.4 });
    function cyl(r, y0, y1, mat, seg) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, seg || 40), mat);
      m.position.y = (y0 + y1) / 2;
      tube.add(m);
      return m;
    }
    cyl(0.126, -0.10, 0, ring);                    // twist ring at the base
    cyl(0.12, 0, 0.62, body);                      // the tube
    var band = cyl(0.1215, 0.24, 0.46, new THREE.MeshStandardMaterial({ map: labelTexture(), roughness: 0.4 }));
    band.rotation.y = -0.6;                        // label towards the viewer
    cyl(0.122, 0.62, 0.68, white);                 // collar
    cyl(0.095, 0.68, 0.80, grease, 32);            // the stick, twisted up
    var tip = new THREE.Mesh(new THREE.SphereGeometry(0.095, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), grease);
    tip.scale.y = 0.37;
    tip.position.y = 0.80;
    tube.add(tip);
    return tube;
  }

  function ensureDemo() {
    if (demo.group) return;
    demo.group = new THREE.Group();
    demo.tube = buildGreaseTube();
    // Lay it on its side, stick pointing in at the cork, then swing it round
    // so it comes from the front-right rather than straight across.
    var holder = new THREE.Group();
    demo.tube.rotation.z = Math.PI / 2;            // +y (the stick) now points to -x
    holder.add(demo.tube);
    holder.rotation.y = -TUBE_YAW;               // negative: towards the camera
    demo.holder = holder;
    demo.group.add(holder);
    root.add(demo.group);
    demo.coatMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03,
      emissive: 0x4a4436, transparent: true, opacity: 0, depthWrite: false
    });
  }

  function showDemoPieces() {
    showReference(false);
    Object.keys(P).forEach(function (k) {
      P[k].visible = k === 'upper';
      focusTarget[k] = 1;
    });
    hands.root.visible = false;
    if (rigged) rigged.group.visible = false;
  }

  function setDemo(name) {
    var on = name === 'cork';
    if (on === demo.on) return;
    demo.on = on;
    if (on) {
      ensureDemo();
      demo.group.visible = true;
      demo.t = 0;
      demo.spin = 0;
      demo.painted = -1;
      showDemoPieces();
    } else {
      if (demo.group) demo.group.visible = false;
      if (demo.coat) demo.coat.visible = false;
      P.upper.rotation.y = 0;
      Object.keys(P).forEach(function (k) { P[k].visible = true; });
      setAssemblyStep(assemblyStepNow);
      setHands(handsWanted);
    }
  }

  /** The glossy layer over the part of the cork the tube has touched. */
  function paint(fromTheta, length) {
    if (Math.abs(length - demo.painted) < 0.02) return;
    demo.painted = length;
    if (demo.coat) { P.upper.remove(demo.coat); demo.coat.geometry.dispose(); demo.coat = null; }
    if (length <= 0.001) return;
    demo.coat = new THREE.Mesh(
      new THREE.CylinderGeometry(CORK_R + 0.004, CORK_R + 0.004, CORK_H * 0.96, 48, 1, true, fromTheta, length),
      demo.coatMat
    );
    demo.coat.position.y = CORK_Y;
    P.upper.add(demo.coat);
  }

  function ease(x) { return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x); }

  function updateDemo(dt) {
    if (!demo.on) return;
    demo.t = (demo.t + dt) % DEMO_LOOP;
    var t = demo.t;
    if (t < dt) { demo.painted = -1; paint(0, 0); demo.coatMat.opacity = 0; }

    // The joint turns slowly all the time, and briskly while the grease goes on.
    var touching = t >= 1.0 && t < 4.4;
    demo.spin += dt * (touching ? (2 * Math.PI) / 3.4 : 0.35);
    // Turned this way the greased part comes round to the front first,
    // trailing the tube, so you see it go on.
    P.upper.rotation.y = -demo.spin;
    if (t >= 1.0 && t - dt < 1.0) demo.spin0 = demo.spin;

    // Tube: in, along the cork, out.
    var reach = t < 1.0 ? ease(t / 1.0) : t < 4.4 ? 1 : 1 - ease((t - 4.4) / 0.8);
    var far = 2.4;
    var dist = CORK_R + TUBE_TIP + 0.004 + (1 - reach) * far;
    demo.tube.position.set(0, 0, 0);
    demo.holder.position.set(0, CORK_Y + (touching ? Math.sin((t - 1.0) * 4.2) * CORK_H * 0.32 : 0), 0);
    // The tube is laid along -x from its base; push its base out to `dist`.
    demo.tube.position.x = dist;
    demo.holder.visible = t < 5.3;

    // Grease follows the contact point round the turning cork.
    var turned = Math.min(2 * Math.PI, Math.max(0, (t >= 1.0 ? demo.spin : demo.spin0) - demo.spin0));
    // With the joint at -spin, the contact point sits at local θc + spin.
    if (t >= 1.0 && t < 4.4) paint(CONTACT_THETA + demo.spin0, turned);
    else if (t >= 4.4 && demo.painted < 2 * Math.PI - 0.05) paint(CONTACT_THETA + demo.spin0, 2 * Math.PI);

    // Fresh grease is glossy; rubbed in it shines once, then settles and fades.
    var o;
    if (t < 1.0) o = 0;
    else if (t < 5.2) o = 0.9;
    else if (t < 6.4) o = 0.9 + 0.1 * Math.sin(((t - 5.2) / 1.2) * Math.PI);
    else o = 0.9 * (1 - ease((t - 6.4) / 1.0));
    demo.coatMat.opacity = o;
    // A soft glow sweeps once through it while it's "rubbed in".
    var rub = t >= 5.2 && t < 6.4 ? Math.sin(((t - 5.2) / 1.2) * Math.PI) : 0;
    demo.coatMat.emissive.setRGB(0.29 + 0.25 * rub, 0.27 + 0.22 * rub, 0.21 + 0.14 * rub);
  }

  function update(dt, elapsed) {
    updateDemo(dt);
    hands.update(dt);
    updateDebugLines();
    if (rigged) {
      rigged.left.update(dt, root);
      rigged.right.update(dt, root);
    }
    var k = Math.min(1, dt * 5);
    Object.keys(current).forEach(function (name) {
      current[name] += (target[name] - current[name]) * k;
    });
    P.mouthpiece.position.y = current.mouthpiece;
    P.barrel.position.y = current.barrel;
    P.lower.position.y = current.lower;
    P.bell.position.y = current.bell;
    reedGroup.position.set(0, REED_OUT.y * current.reed, REED_OUT.z * current.reed);
    ligGroup.position.y = LIG_OUT.y * current.lig;

    // Dimming darkens the material instead of fading it, so unfocused parts
    // stay solid rather than showing their own keywork through the body.
    Object.keys(P).forEach(function (name) {
      focusCurrent[name] += (focusTarget[name] - focusCurrent[name]) * k;
      var o = focusCurrent[name];
      partMats[name].forEach(function (m) {
        var base = m.userData.baseColor;
        if (base === undefined) return;
        m.color.setHex(base).lerp(DIM_COLOR, (1 - o) * 0.85);
        if (m.userData.baseEnv !== undefined) {
          m.envMapIntensity = m.userData.baseEnv * (0.12 + 0.88 * o);
        }
      });
    });

    // Keys snap down fast and spring back a touch slower, like real springs.
    movers.concat(ref ? ref.movers : []).forEach(function (mv) {
      var rate = mv.target > mv.t ? 22 : 14;
      var next = mv.t + (mv.target - mv.t) * Math.min(1, dt * rate);
      if (Math.abs(next - mv.t) < 1e-4 && mv.ready) return;
      mv.t = next;
      mv.ready = true;
      if (mv.slide) {
        mv.group.position.copy(mv.pivot).addScaledVector(mv.slide, mv.t);
      } else {
        mv.group.quaternion.setFromAxisAngle(mv.axis, mv.a0 + (mv.a1 - mv.a0) * mv.t);
      }
    });

    var pulse = 0.72 + 0.28 * Math.sin(elapsed * 5.2);
    var lightSets = [keys].concat(ref ? [ref.keys] : []);
    lightSets.forEach(function (keys) { Object.keys(keys).forEach(function (id) {
      var h = keys[id];
      h.t += (h.target - h.t) * Math.min(1, dt * 9);
      var lit = h.t * pulse;
      h.meshes.forEach(function (m) {
        m.material.emissive.copy(ACCENT);
        m.material.emissiveIntensity = lit * 2.6;
        m.material.color.set(h.baseColor).lerp(ACCENT, h.t * 0.42);
      });
      h.glow.material.opacity = lit * 0.9;
      var s = 1 + h.t * 0.16 + (1 - pulse) * 0.1;
      h.glow.scale.set(s, s, s);
    }); });
  }

  root.position.y = -HEIGHT / 2;
  var wrapper = new THREE.Group();
  wrapper.add(root);

  return {
    root: wrapper,
    setActiveKeys: setActiveKeys,
    setAssemblyStep: setAssemblyStep,
    setDemo: setDemo,
    setHands: setHands,
    attachRiggedHands: attachRiggedHands,
    setDebug: setDebug,
    /** Height span of every fingering key on the instrument showing, in model units. */
    keyRange: function () {
      var set = currentAnchors();
      var lo = Infinity, hi = -Infinity;
      Object.keys(set).forEach(function (id) {
        if (id === 'thumbRest') return;
        lo = Math.min(lo, set[id].y);
        hi = Math.max(hi, set[id].y);
      });
      return isFinite(lo) ? [lo - HEIGHT / 2, hi - HEIGHT / 2] : [-2.4, 2.6];
    },
    /** Keys currently lit on the instrument that is showing. */
    litKeys: function () {
      var set = ref && ref.group.visible ? ref.keys : keys;
      return Object.keys(set).filter(function (id) { return set[id].target === 1; });
    },
    useReference: useReference,
    setBodyCut: setBodyCut,
    /** Where the bell and the upper joint end on the instrument that is showing. */
    joints: function () {
      return ref && ref.group.visible && ref.joints ? ref.joints : { bell: BELL_TOP, upper: UPPER_TOP };
    },
    layout: function () { return ref ? ref.layout : null; },
    debugReport: debugReport,
    anchors: anchors,
    update: update
  };
}



/**
 * Hands gripping the instrument, built to human proportions.
 *
 * One scene unit is ~63mm (the instrument is 10.48 units for a 660mm clarinet),
 * so a finger is about 1.35 units across three phalanges of 0.63 / 0.40 / 0.32.
 * Each finger is solved backwards from its fingertip: the tip is pinned to its
 * tone hole and the chain is walked outwards, curling a fixed amount at each
 * joint. That guarantees the pad lands on the hole while the knuckle ends up
 * where a real knuckle would — roughly 40mm clear of the body.
 */
function buildHands() {
  var group = new THREE.Group();

  var skin = new THREE.MeshPhysicalMaterial({
    color: 0xd9a583, roughness: 0.72, metalness: 0,
    clearcoat: 0.12, clearcoatRoughness: 0.7,
    transparent: true, opacity: 0.93
  });
  var nail = new THREE.MeshPhysicalMaterial({
    color: 0xe9c3ab, roughness: 0.35, metalness: 0, clearcoat: 0.6
  });

  var boneGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
  var jointGeo = new THREE.SphereGeometry(1, 16, 12);
  var UP = new THREE.Vector3(0, 1, 0);

  function cyl(y, angleDeg, radius) {
    var a = angleDeg * D2R;
    return new THREE.Vector3(Math.sin(a) * radius, y, Math.cos(a) * radius);
  }

  function aim(mesh, from, to, r0, r1) {
    var d = to.clone().sub(from);
    var len = Math.max(1e-4, d.length());
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.scale.set((r0 + r1) / 2, len, (r0 + r1) / 2);
    mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  }

  /** Human phalanx lengths, longest finger first, scaled per digit. */
  var PHALANX = { proximal: 0.63, middle: 0.40, distal: 0.32 };
  var FINGER_SCALE = { index: 0.90, middle: 1.0, ring: 0.93, little: 0.74 };
  var THICKNESS = { proximal: 0.072, middle: 0.064, distal: 0.055 };

  var fingers = [];

  /**
   * @param hole   {y, angle} the tone hole the pad rests on
   * @param side   -1 when the hand wraps from the -angle side
   * @param digit  key into FINGER_SCALE
   */
  function addFinger(id, hole, digit, side, curve) {
    var meshes = { bones: [], joints: [] };
    for (var i = 0; i < 3; i++) {
      var b = new THREE.Mesh(boneGeo, skin);
      var j = new THREE.Mesh(jointGeo, skin);
      group.add(b, j);
      meshes.bones.push(b);
      meshes.joints.push(j);
    }
    var tipJoint = new THREE.Mesh(jointGeo, skin);
    group.add(tipJoint);
    meshes.joints.push(tipJoint);

    var nailMesh = new THREE.Mesh(jointGeo, nail);
    nailMesh.scale.set(0.042, 0.020, 0.052);
    group.add(nailMesh);

    var f = {
      id: id, hole: hole, side: side, digit: digit,
      curve: curve === undefined ? 1 : curve,
      meshes: meshes, nail: nailMesh, t: 1, target: 1,
      knuckle: new THREE.Vector3()
    };
    fingers.push(f);
    return f;
  }

  function layout(f, press) {
    var scale = FINGER_SCALE[f.digit];
    var lens = [
      PHALANX.distal * scale,
      PHALANX.middle * scale,
      PHALANX.proximal * scale
    ];
    var thick = [THICKNESS.distal, THICKNESS.middle, THICKNESS.proximal];

    var lift = 0.02 + (1 - press) * 0.22;
    var pad = cyl(f.hole.y, f.hole.angle, radiusAt(f.hole.y) + lift);

    var theta = f.hole.angle * D2R;
    // Direction from the pad back towards the knuckle: across the tube, tilted
    // just off the wood. Photographs of the grip show the finger lying across
    // the body almost straight, not wrapped tightly around it.
    var tang = new THREE.Vector2(Math.cos(theta), -Math.sin(theta)).multiplyScalar(f.side);
    var radial = new THREE.Vector2(Math.sin(theta), Math.cos(theta));
    var tilt = 20 * D2R;
    var dir = tang.clone().multiplyScalar(Math.cos(tilt))
      .add(radial.clone().multiplyScalar(Math.sin(tilt)))
      .normalize();

    // The pad, not the tip, is what covers the hole — the fingertip carries on
    // past the far side of the body.
    var PAD_ALONG_DISTAL = 0.38;
    var tip = new THREE.Vector2(pad.x, pad.z)
      .sub(dir.clone().multiplyScalar(lens[0] * PAD_ALONG_DISTAL));

    var curl = [16, 24, 18].map(function (d) {
      return d * D2R * f.curve * (0.75 + 0.25 * press);
    });

    var p2 = new THREE.Vector2(tip.x, tip.y);
    var y = pad.y - (f.side > 0 ? -1 : 1) * lens[0] * PAD_ALONG_DISTAL * (f.slant || 0);
    var points = [new THREE.Vector3(p2.x, y, p2.y)];
    for (var i = 0; i < 3; i++) {
      p2 = p2.clone().add(dir.clone().multiplyScalar(lens[i]));
      // Fingers slant slightly along the body rather than sitting square to it.
      y += (f.side > 0 ? 1 : -1) * lens[i] * (f.slant || 0);
      points.push(new THREE.Vector3(p2.x, y, p2.y));
      var c = Math.cos(curl[i]), sn = Math.sin(curl[i]);
      dir = new THREE.Vector2(dir.x * c - dir.y * sn, dir.x * sn + dir.y * c).normalize();
    }

    for (var b = 0; b < 3; b++) {
      aim(f.meshes.bones[b], points[b], points[b + 1], thick[b], thick[b]);
    }
    for (var jI = 0; jI < 4; jI++) {
      f.meshes.joints[jI].position.copy(points[jI]);
      var r = jI === 0 ? thick[0] * 0.9 : thick[Math.min(jI, 2)] * 1.02;
      f.meshes.joints[jI].scale.setScalar(r);
    }
    f.knuckle.copy(points[3]);

    var back = points[1].clone().sub(points[0]).normalize();
    f.nail.position.copy(points[0]).add(back.multiplyScalar(thick[0] * 0.5));
    f.nail.lookAt(points[1]);
  }

  /**
   * Back of the hand: a rounded slab spanning the knuckles and running back to
   * the wrist. Built from the extruded rounded profile rather than a stretched
   * sphere, which read as a floating disc.
   */
  function addPalm(members) {
    // width = knuckles to wrist, height = across the four knuckles.
    var slab = new THREE.Mesh(paddleGeometry(0.92, 1.24, 0.30, 0.26), skin);
    var wrist = new THREE.Mesh(boneGeo, skin);
    group.add(slab, wrist);
    return { slab: slab, wrist: wrist, members: members };
  }

  function layoutPalm(palm) {
    var a = palm.members[0].knuckle;
    var b = palm.members[palm.members.length - 1].knuckle;
    var mid = a.clone().add(b).multiplyScalar(0.5);

    // Basis: Z out from the instrument (the slab's extrusion), Y along the
    // body, X back towards the wrist.
    var zAxis = new THREE.Vector3(mid.x, 0, mid.z).normalize();
    var yAxis = new THREE.Vector3(0, 1, 0);
    var xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    yAxis.crossVectors(zAxis, xAxis).normalize();
    palm.slab.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis)
    );

    // Sit the slab just behind the knuckle line, offset along its own width.
    var centre = mid.clone()
      .add(zAxis.clone().multiplyScalar(0.06))
      .add(xAxis.clone().multiplyScalar(0.40));
    palm.slab.position.copy(centre);

    var wristStart = centre.clone().add(xAxis.clone().multiplyScalar(0.42));
    var wristEnd = wristStart.clone().add(xAxis.clone().multiplyScalar(0.55));
    wristEnd.y += (a.y > b.y ? -0.22 : 0.22);
    aim(palm.wrist, wristStart, wristEnd, 0.20, 0.20);
  }

  // Left hand, upper joint. Fingers curved, thumb straight (method book p.9).
  var L1 = addFinger('L1', { y: 6.78, angle: 0 }, 'index', 1);
  var L2 = addFinger('L2', { y: 6.22, angle: 0 }, 'middle', 1);
  var L3 = addFinger('L3', { y: 5.66, angle: 0 }, 'ring', 1);
  var Lp = addFinger('Lp', { y: 5.06, angle: 44 }, 'little', 1);
  var LT = addFinger('T', { y: 6.95, angle: 180 }, 'index', -1, 0.35);
  var leftPalm = addPalm([L1, Lp]);

  // Right hand, lower joint, fingers slanting slightly downward.
  var R1 = addFinger('R1', { y: 4.22, angle: 0 }, 'index', 1);
  var R2 = addFinger('R2', { y: 3.64, angle: 0 }, 'middle', 1);
  var R3 = addFinger('R3', { y: 3.06, angle: 0 }, 'ring', 1);
  var Rp = addFinger('Rp', { y: 2.40, angle: -44 }, 'little', 1);
  var RT = addFinger('RT', { y: 3.50, angle: 180 }, 'index', -1, 0.35);
  var rightPalm = addPalm([R1, Rp]);

  [L1, L2, L3, Lp, R1, R2, R3, Rp].forEach(function (f) { f.slant = 0.10; });
  LT.slant = 0; RT.slant = 0;

  fingers.forEach(function (f) { layout(f, 1); });
  layoutPalm(leftPalm);
  layoutPalm(rightPalm);

  /** Which fingering keys make each finger press down. */
  var TRIGGERS = {
    L1: ['L1', 'ThA', 'ThGs'], L2: ['L2'], L3: ['L3'], T: ['T', 'REG'],
    Lp: ['LpE', 'LpF', 'LpFs', 'LpGs'],
    R1: ['R1', 'RS4'], R2: ['R2'], R3: ['R3'],
    Rp: ['RpE', 'RpF', 'RpFs', 'RpGs'],
    RT: []  // the right thumb only ever rests on the thumb rest
  };

  return {
    root: group,
    setActiveKeys: function (list) {
      var set = {};
      (list || []).forEach(function (k) { set[k] = true; });
      fingers.forEach(function (f) {
        if (f.id === 'RT') { f.target = 1; return; }
        f.target = TRIGGERS[f.id].some(function (k) { return set[k]; }) ? 1 : 0;
      });
    },
    update: function (dt) {
      var k = Math.min(1, dt * 9);
      var moved = false;
      fingers.forEach(function (f) {
        var next = f.t + (f.target - f.t) * k;
        if (Math.abs(next - f.t) > 0.0005) {
          f.t = next;
          layout(f, f.t);
          moved = true;
        }
      });
      if (moved) {
        layoutPalm(leftPalm);
        layoutPalm(rightPalm);
      }
    }
  };
}


/**
 * Rigged-hand support.
 *
 * The model is a first-person pair of arms sharing one skeleton, so it is
 * loaded once per hand and the opposite hand chain is collapsed away. Each copy
 * is then rotated so the model's own finger
 * axis points where we want it and slid so the wrist bone lands beside the
 * instrument. Finger bones are driven straight from the fingering data.
 */
var HAND_BONES = {
  left: {
    wrist: 'handL_031',
    // The hand chains hang off the skeleton root, not off the clavicles, so
    // hiding an arm leaves its hand behind — both have to go.
    otherHandRoot: 'forearmR001_09',
    index: ['f_index01L_037', 'f_index02L_038', 'f_index03L_039'],
    middle: ['f_middle01L_045', 'f_middle02L_046', 'f_middle03L_047'],
    ring: ['f_ring01L_041', 'f_ring02L_042', 'f_ring03L_043'],
    pinky: ['f_pinky01L_033', 'f_pinky02L_034', 'f_pinky03L_035'],
    thumb: ['thumb01L_048', 'thumb02L_049', 'thumb03L_050'],
    tip: 'f_index03L_end_059',
    tips: {
      index: 'f_index03L_end_059',
      middle: 'f_middle03L_end_061',
      ring: 'f_ring03L_end_060',
      pinky: 'f_pinky03L_end_058',
      thumb: 'thumb03L_end_00'
    },
    /** Tone hole each finger has to cover, in the instrument's own space. */
    holes: {
      index: { y: 6.78, angle: 0 },
      middle: { y: 6.22, angle: 0 },
      ring: { y: 5.66, angle: 0 },
      // Rest point in the middle of the little-finger cluster, on the plates.
      pinky: { y: 5.10, angle: 46, lift: 0.088 },
      thumb: { y: 6.95, angle: 180 }
    }
  },
  right: {
    wrist: 'handR_010',
    otherHandRoot: 'forearmL001_030',
    index: ['f_index01R_027', 'f_index02R_028', 'f_index03R_029'],
    middle: ['f_middle01R_016', 'f_middle02R_017', 'f_middle03R_018'],
    ring: ['f_ring01R_020', 'f_ring02R_021', 'f_ring03R_022'],
    pinky: ['f_pinky01R_012', 'f_pinky02R_013', 'f_pinky03R_014'],
    thumb: ['thumb01R_023', 'thumb02R_024', 'thumb03R_025'],
    tip: 'f_index03R_end_057',
    tips: {
      index: 'f_index03R_end_057',
      middle: 'f_middle03R_end_054',
      ring: 'f_ring03R_end_055',
      pinky: 'f_pinky03R_end_053',
      thumb: 'thumb03R_end_056'
    },
    holes: {
      index: { y: 4.22, angle: 0 },
      middle: { y: 3.64, angle: 0 },
      ring: { y: 3.06, angle: 0 },
      pinky: { y: 2.62, angle: -48, lift: 0.088 },
      thumb: { y: 3.50, angle: 180 }
    }
  }
};

/**
 * How the hand is placed on the instrument.
 *
 * Earlier revisions drove every joint with free inverse kinematics starting
 * from a flat open hand, which is why the fingers kept crossing the body and
 * splaying: CCD will happily find a pose that reaches a tone hole straight
 * through the instrument. This version poses the hand the way the reference
 * photographs show it first — a fixed, natural curl at every joint — and only
 * then fits that finished shape onto the holes, leaving the solver a few
 * degrees of correction rather than free rein.
 */
var HAND_FIT = {
  /** Wrist-to-middle-fingertip length in scene units (~190mm at 63mm/unit). */
  handLength: 3.05,
  /** How far proud of the body a pad sits when its hole is covered. */
  padGap: 0.03,
  /** How far a finger lifts off an open hole. */
  liftGap: 0.30,
  /**
   * Which way the palm faces once the hand is seated. The knuckles end up on
   * the opposite side, so this really says which side of the body the hand
   * comes from: the left hand wraps in from +X, the right from -X, and both
   * ride a little above their holes so the fingers drape down onto them.
   */
  left: { palmSign: -1, palmAim: [-0.94, -0.26, 0.12] },
  right: { palmSign: 1, palmAim: [0.94, -0.20, 0.16] }
};

/**
 * The grip itself, in degrees per joint: knuckle, middle, tip.
 *
 * `press` is the shape with the pad on the hole; `open` is the same hand with
 * the knuckle extended so the finger hovers clear. Real players lift almost
 * entirely from the knuckle, which is why only the first number changes much.
 */
var GRIP = {
  index: { press: [33, 43, 17], open: [14, 40, 15], spread: 10 },
  middle: { press: [35, 46, 19], open: [16, 43, 17], spread: 0 },
  ring: { press: [36, 48, 21], open: [17, 45, 19], spread: -10 },
  pinky: { press: [35, 50, 23], open: [16, 47, 21], spread: -22 },
  thumb: { press: [24, 20, 12], open: [20, 17, 10], spread: 0 }
};

/**
 * @param layout  optional {radiusAt, holes} for an instrument other than the
 *                procedural one; the hand is fitted to that model's holes.
 */
function buildRiggedHand(gltfScene, which, layout) {
  var names = HAND_BONES[which];
  var bodyRadius = layout ? layout.radiusAt : radiusAt;
  var holes = layout ? layout.holes[which] : names.holes;
  var fit = HAND_FIT[which];
  var root = new THREE.Group();
  var inner = gltfScene;
  root.add(inner);

  var wrist = inner.getObjectByName(names.wrist);
  var tip = inner.getObjectByName(names.tip);
  var indexBase = inner.getObjectByName(names.index[0]);
  var pinkyBase = inner.getObjectByName(names.pinky[0]);
  if (!wrist || !tip || !indexBase || !pinkyBase) return null;

  // Only the opposite hand is removed. Collapsing the shoulder chains as well
  // tore the mesh: vertices weighted to a shrunken bone collapse onto it, which
  // is what turned the forearms into detached spikes.
  var other = inner.getObjectByName(names.otherHandRoot);
  if (other) other.scale.setScalar(0.0001);

  // The hand is translucent so the key underneath still reads, but it must
  // keep writing depth: without that its own front and back faces blend into
  // each other and the hand looks like loose floating pieces.
  inner.traverse(function (n) {
    if (!n.isMesh || !n.material) return;
    var mats = Array.isArray(n.material) ? n.material : [n.material];
    mats.forEach(function (m) {
      m.transparent = true;
      m.opacity = 0.86;
      m.depthWrite = true;
      m.side = THREE.FrontSide;
      if (m.color) m.color.setHex(0xd9a882);
      if ('roughness' in m) m.roughness = 0.74;
      if ('metalness' in m) m.metalness = 0;
    });
  });

  // Throw away everything above the wrist.
  //
  // The model is a whole upper body, and the forearms are what filled half the
  // screen with a pale slab. Scaling those bones away is not an option — the
  // hands hang off them, and shrinking a bone drags its skinned vertices into a
  // spike — so the arm is removed as geometry instead.
  //
  // Two tests, because either alone leaves a mess. Summing the weight over the
  // hand chain (rather than taking the strongest bone) is what stops holes
  // opening in the palm where a vertex is shared with the forearm; cutting on a
  // plane through the wrist in bind space is what makes the edge a straight
  // sleeve rather than the sawtooth a per-vertex test leaves behind.
  /**
   * Closes the opening the cut leaves at the wrist.
   *
   * Left open, the sleeve showed the inside of the hand from behind — a dark
   * hollow ringed by folded flaps that made the hand look broken. The edges
   * the cut opened (boundary edges now, but not before) are chained into
   * loops and each loop is filled with a fan. The fan gets its own copies of
   * the rim vertices, with normals turned partly back up the arm so it shades
   * as a rounded end; the copies keep their skin weights and move with the
   * wrist.
   *
   * Edges are matched by position, not index: UV seams split vertices, and
   * matching by index would read every seam as an opening.
   */
  function capCut(g, oldIndex, tris, axis) {
    var pos = g.getAttribute('position');
    var weld = {};
    var canon = new Int32Array(pos.count);
    for (var v = 0; v < pos.count; v++) {
      var k = Math.round(pos.getX(v) * 1e4) + ',' + Math.round(pos.getY(v) * 1e4) + ',' + Math.round(pos.getZ(v) * 1e4);
      if (weld[k] === undefined) weld[k] = v;
      canon[v] = weld[k];
    }
    function boundary(list) {
      var count = {}, dir = {};
      for (var i = 0; i < list.length; i += 3) {
        for (var e = 0; e < 3; e++) {
          var a = canon[list[i + e]], b = canon[list[i + (e + 1) % 3]];
          var key = a < b ? a + '_' + b : b + '_' + a;
          count[key] = (count[key] || 0) + 1;
          dir[key] = [a, b];
        }
      }
      var edges = {};
      Object.keys(count).forEach(function (key) { if (count[key] === 1) edges[key] = dir[key]; });
      return edges;
    }
    var before = {};
    if (oldIndex) {
      var all = [];
      for (var i = 0; i < oldIndex.count; i++) all.push(oldIndex.getX(i));
      before = boundary(all);
    }
    var after = boundary(tris);
    // New openings only, as a -> b in the winding of the faces that remain.
    var next = {};
    Object.keys(after).forEach(function (key) {
      if (before[key]) return;
      next[after[key][0]] = after[key][1];
    });

    var loops = [];
    var used = {};
    Object.keys(next).forEach(function (s) {
      var start = +s;
      if (used[start]) return;
      var loop = [];
      var cur = start;
      while (cur !== undefined && !used[cur]) {
        used[cur] = true;
        loop.push(cur);
        cur = next[cur];
      }
      if (cur === start && loop.length >= 3) loops.push(loop);
    });
    if (!loops.length) return tris;

    // Append rim copies (every attribute), then point their normals up the arm.
    var extra = 0;
    loops.forEach(function (l) { extra += l.length; });
    var base = pos.count;
    Object.keys(g.attributes).forEach(function (name) {
      var attr = g.attributes[name];
      var size = attr.itemSize;
      var arr = new attr.array.constructor((attr.count + extra) * size);
      arr.set(attr.array.subarray(0, attr.count * size));
      var w = attr.count;
      loops.forEach(function (l) {
        l.forEach(function (src) {
          for (var c = 0; c < size; c++) arr[w * size + c] = attr.array[src * size + c];
          w++;
        });
      });
      var fresh = new THREE.BufferAttribute(arr, size, attr.normalized);
      g.setAttribute(name, fresh);
    });
    var nrm = g.getAttribute('normal');
    var w2 = base;
    var capped = tris.slice();
    loops.forEach(function (l) {
      var first = w2;
      // Part rim normal, part up-the-arm: shades as a rounded wrist end
      // rather than a flat disc catching one light.
      for (var i = 0; i < l.length; i++) {
        if (!nrm) break;
        var nx = nrm.getX(w2 + i) * 0.6 - axis.x * 0.4;
        var ny = nrm.getY(w2 + i) * 0.6 - axis.y * 0.4;
        var nz = nrm.getZ(w2 + i) * 0.6 - axis.z * 0.4;
        var len = Math.hypot(nx, ny, nz) || 1;
        nrm.setXYZ(w2 + i, nx / len, ny / len, nz / len);
      }
      // The faces walk the rim a -> b; the cap walks it the other way round.
      for (var t = 1; t + 1 < l.length; t++) capped.push(first, first + t + 1, first + t);
      w2 += l.length;
    });
    return capped;
  }

  (function trimToHand() {
    // Everything from the wrist down, taken from the skeleton rather than a
    // list of names: the model also carries a metacarpal bone per finger
    // (palm_index, palm_middle, …), and leaving those out is what opened a
    // ragged hole in the middle of each palm.
    var keep = {};
    wrist.traverse(function (b) { keep[b.name] = true; });

    var _m = new THREE.Matrix4();
    var _bp = new THREE.Vector3();
    var _vp = new THREE.Vector3();

    inner.traverse(function (n) {
      if (!n.isSkinnedMesh || !n.skeleton) return;
      var g = n.geometry;
      var si = g.getAttribute('skinIndex');
      var sw = g.getAttribute('skinWeight');
      var pos = g.getAttribute('position');
      if (!si || !sw || !pos) return;

      var bones = n.skeleton.bones;
      var boneOk = bones.map(function (b) { return !!keep[b.name]; });

      /**
       * Bind-pose position of a bone, in the same space as the vertices.
       *
       * The inverse bind matrices live in the mesh's bind space, which is only
       * the geometry's own space when bindMatrix is the identity — it is not
       * here, and skipping the conversion put the cut plane through the middle
       * of the palm and chewed a hole in it.
       */
      function bindPos(bone, out) {
        var i = bones.indexOf(bone);
        if (i < 0) return null;
        _m.copy(n.skeleton.boneInverses[i]).invert().premultiply(n.bindMatrixInverse);
        return out.setFromMatrixPosition(_m);
      }

      // Plane through the wrist, facing the fingers.
      var axis = null, offset = 0;
      var forearm = wrist.parent;
      if (forearm && bindPos(wrist, _bp)) {
        var wristBind = _bp.clone();
        if (bindPos(forearm, _vp)) {
          var span = wristBind.distanceTo(_vp);
          axis = wristBind.clone().sub(_vp).normalize();
          // Start the cut a little up the forearm so the whole wrist survives.
          offset = -axis.dot(wristBind.clone().addScaledVector(axis, -0.16 * span));
        }
      }

      var vertOk = new Uint8Array(si.count);
      for (var v = 0; v < si.count; v++) {
        var hand = 0;
        for (var c = 0; c < 4; c++) {
          if (boneOk[si.getComponent(v, c)]) hand += sw.getComponent(v, c);
        }
        if (hand <= 0.02) continue;
        if (axis) {
          _vp.fromBufferAttribute(pos, v);
          if (axis.dot(_vp) + offset < 0) continue;
        }
        vertOk[v] = 1;
      }

      var idx = g.index;
      var out = [];
      if (idx) {
        for (var i = 0; i < idx.count; i += 3) {
          var a = idx.getX(i), b = idx.getX(i + 1), c2 = idx.getX(i + 2);
          if (vertOk[a] && vertOk[b] && vertOk[c2]) out.push(a, b, c2);
        }
      } else {
        for (var j = 0; j < si.count; j += 3) {
          if (vertOk[j] && vertOk[j + 1] && vertOk[j + 2]) out.push(j, j + 1, j + 2);
        }
      }
      if (!out.length) return;
      if (axis) out = capCut(g, idx, out, axis);
      g.setIndex(out);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      n.frustumCulled = false;
    });
  })();

  var _p = new THREE.Vector3();
  function worldOf(obj, out) {
    obj.updateWorldMatrix(true, false);
    return (out || new THREE.Vector3()).setFromMatrixPosition(obj.matrixWorld);
  }

  inner.updateMatrixWorld(true);
  var wristPos = worldOf(wrist);
  var handLen = wristPos.distanceTo(worldOf(tip, _p));
  inner.scale.multiplyScalar(HAND_FIT.handLength / Math.max(1e-6, handLen));
  inner.updateMatrixWorld(true);

  /** Palm normal: the way the pads face when the hand is flat. */
  function palmNormal() {
    inner.updateMatrixWorld(true);
    var w = worldOf(wrist);
    var i = worldOf(indexBase);
    var k = worldOf(pinkyBase);
    return new THREE.Vector3()
      .crossVectors(i.sub(w), k.sub(w))
      .normalize()
      .multiplyScalar(fit.palmSign || 1);
  }

  function holePoint(spec, gap) {
    var r = bodyRadius(spec.y) + (spec.lift || 0) + gap;
    var a = spec.angle * D2R;
    return new THREE.Vector3(Math.sin(a) * r, spec.y, Math.cos(a) * r);
  }

  var FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];

  // Every joint is curled about an axis fixed in its own rest frame. Measuring
  // the axis once, in bone space, is what makes the pose independent of where
  // the hand ends up: the same numbers give the same grip before and after the
  // hand is rotated onto the instrument.
  var palm0 = palmNormal();
  var _q0 = new THREE.Quaternion();

  var fingers = FINGERS.map(function (name) {
    var bones = names[name].map(function (n) { return inner.getObjectByName(n); });
    var fTip = inner.getObjectByName(names.tips[name]);
    if (bones.some(function (b) { return !b; }) || !fTip) return null;

    bones.forEach(function (b, i) {
      var child = i + 1 < bones.length ? bones[i + 1] : fTip;
      b.updateWorldMatrix(true, false);
      b.getWorldQuaternion(_q0).invert();
      var dir = child.position.clone().normalize();
      var palmLocal = palm0.clone().applyQuaternion(_q0).normalize();
      var bend = new THREE.Vector3().crossVectors(dir, palmLocal);
      if (bend.lengthSq() < 1e-8) bend.set(1, 0, 0);
      b.userData.restQ = b.quaternion.clone();
      b.userData.bend = bend.normalize();
      b.userData.spreadAxis = palmLocal;
    });

    return {
      name: name,
      bones: bones,
      tip: fTip,
      hole: holes[name] || names.holes[name],
      grip: GRIP[name],
      t: name === 'thumb' ? 1 : 0,
      target: name === 'thumb' ? 1 : 0,
      settled: false
    };
  }).filter(Boolean);

  var byName = {};
  fingers.forEach(function (f) { byName[f.name] = f; });

  var _qa = new THREE.Quaternion();
  var _qb = new THREE.Quaternion();

  /** Lays the fixed grip onto one finger, `press` running 0 (open) to 1. */
  function poseFinger(f, press) {
    var g = f.grip;
    for (var i = 0; i < f.bones.length; i++) {
      var b = f.bones[i];
      var deg = g.open[i] + (g.press[i] - g.open[i]) * press;
      b.quaternion.copy(b.userData.restQ);
      if (i === 0 && g.spread) {
        b.quaternion.multiply(
          _qa.setFromAxisAngle(b.userData.spreadAxis, g.spread * D2R)
        );
      }
      b.quaternion.multiply(_qb.setFromAxisAngle(b.userData.bend, deg * D2R));
      // Remember the posed angle: the correction pass below is measured
      // against the grip, not against the model's flat rest pose.
      b.userData.poseQ = b.quaternion.clone();
    }
  }

  // ---- Seat the finished hand on the instrument -------------------------
  //
  // Two fingertips and the palm direction fully determine the placement, so
  // the index and ring pads are pinned to their holes and the roll about that
  // line is chosen to face the palm at the body. The knuckles then land where
  // the curl puts them, which is the whole point: they come out on the far
  // side, with the fingers wrapping over the top, as in the photographs.
  ['index', 'ring'].forEach(function (n) { if (byName[n]) poseFinger(byName[n], 1); });
  inner.updateMatrixWorld(true);

  var ti = worldOf(byName.index.tip);
  var tr = worldOf(byName.ring.tip);
  var hi = holePoint(byName.index.hole, HAND_FIT.padGap);
  var hr = holePoint(byName.ring.hole, HAND_FIT.padGap);

  var spanFrom = tr.clone().sub(ti).normalize();
  var spanTo = hr.clone().sub(hi).normalize();
  inner.quaternion.premultiply(
    new THREE.Quaternion().setFromUnitVectors(spanFrom, spanTo)
  );
  inner.updateMatrixWorld(true);

  // Roll about the span so the palm turns to face the body.
  var axis = spanTo;
  var have = palmNormal();
  var want = new THREE.Vector3().fromArray(fit.palmAim).normalize();
  have.sub(axis.clone().multiplyScalar(have.dot(axis)));
  want.sub(axis.clone().multiplyScalar(want.dot(axis)));
  if (have.lengthSq() > 1e-8 && want.lengthSq() > 1e-8) {
    inner.quaternion.premultiply(
      new THREE.Quaternion().setFromUnitVectors(have.normalize(), want.normalize())
    );
    inner.updateMatrixWorld(true);
  }

  ti = worldOf(byName.index.tip);
  tr = worldOf(byName.ring.tip);
  inner.position.add(
    hi.clone().add(hr).multiplyScalar(0.5)
      .sub(ti.clone().add(tr).multiplyScalar(0.5))
  );
  inner.updateMatrixWorld(true);

  // Leave every finger in its open shape now that the fit is measured.
  fingers.forEach(function (f) { poseFinger(f, f.t); });

  // ---- Per-frame correction ---------------------------------------------
  //
  // The grip is anatomically right but the model's fingers are not spaced like
  // the tone holes, so each pad still misses by a few millimetres. One short
  // CCD pass, clamped hard against the posed angles, closes that gap without
  // being free enough to undo the shape.
  var _bonePos = new THREE.Vector3();
  var _tipPos = new THREE.Vector3();
  var _v1 = new THREE.Vector3();
  var _v2 = new THREE.Vector3();
  var _q = new THREE.Quaternion();
  var _qd = new THREE.Quaternion();
  var _bq = new THREE.Quaternion();
  var _pq = new THREE.Quaternion();
  var _rel = new THREE.Quaternion();
  var IDENT = new THREE.Quaternion();
  /** How far a joint may stray from the grip, in radians. */
  var CORRECT_LIMIT = 0.30;
  /**
   * The thumb is the exception. The grip curls it in the palm's plane, but on
   * the instrument it has to swing round behind the body to the thumb ring
   * or the thumb rest, which no few-degree correction can do; with the
   * finger limit it hung in the air beside the joint.
   */
  // Base joints place the thumb; the last joint stays almost straight, so the
  // flat pad presses the ring the way a player's thumb does instead of the
  // tip hooking down onto it.
  var THUMB_LIMIT = [0.9, 1.6, 0.22];
  /** The little finger stretches down to its levers from the knuckle. */
  var PINKY_LIMIT = [0.85, 0.45, 0.30];

  var _ipPos = new THREE.Vector3();
  /** How far back from the thumb tip its pad is, as a fraction of the last segment. */
  var THUMB_PAD = 0.5;
  /**
   * The point that has to land on the key. For fingers that is the tip, which
   * is how the grip was tuned. The thumb lies flat across its ring, so for it
   * the pad — partway along the last segment — is what covers the hole;
   * pinning the tip instead left the ring under the thumb's middle joint.
   */
  function effector(f, out) {
    f.tip.updateWorldMatrix(true, false);
    out.setFromMatrixPosition(f.tip.matrixWorld);
    if (f.name !== 'thumb') return out;
    var last = f.bones[f.bones.length - 1];
    last.updateWorldMatrix(true, false);
    _ipPos.setFromMatrixPosition(last.matrixWorld);
    return out.lerp(_ipPos, THUMB_PAD);
  }

  function correct(f, target) {
    var bones = f.bones;
    var thumb = f.name === 'thumb';
    var limits = thumb ? THUMB_LIMIT : f.name === 'pinky' ? PINKY_LIMIT : null;
    for (var pass = 0; pass < (limits ? 6 : 2); pass++) {
      for (var i = 0; i < bones.length; i++) {
        var bone = bones[i];
        bone.updateWorldMatrix(true, false);
        _bonePos.setFromMatrixPosition(bone.matrixWorld);
        effector(f, _tipPos);
        _v1.copy(_tipPos).sub(_bonePos);
        _v2.copy(target).sub(_bonePos);
        if (_v1.lengthSq() < 1e-9 || _v2.lengthSq() < 1e-9) continue;

        _q.setFromUnitVectors(_v1.normalize(), _v2.normalize());
        _qd.copy(IDENT).slerp(_q, 0.5);
        bone.getWorldQuaternion(_bq);
        _bq.premultiply(_qd);
        bone.parent.getWorldQuaternion(_pq);
        bone.quaternion.copy(_pq.invert().multiply(_bq));

        _rel.copy(bone.userData.poseQ).invert().multiply(bone.quaternion);
        var angle = 2 * Math.acos(Math.min(1, Math.abs(_rel.w)));
        var limit = limits ? limits[i] : CORRECT_LIMIT;
        if (angle > limit) {
          bone.quaternion
            .copy(bone.userData.poseQ)
            .slerp(bone.quaternion, limit / angle);
        }
        bone.updateWorldMatrix(false, true);
      }
    }
  }

  var _goal = new THREE.Vector3();
  var _want = new THREE.Vector3();

  var _tb = new THREE.Vector3(), _tp = new THREE.Vector3(), _tt = new THREE.Vector3();
  var _th = new THREE.Vector3(), _tq = new THREE.Quaternion(), _tw = new THREE.Quaternion();
  var _up = new THREE.Vector3();
  /**
   * Turns the placed thumb about the line from its base to its pad, which
   * leaves the pad where it is, until it points up the instrument. Players'
   * thumbs lie diagonally across the back pointing towards the register key;
   * the solver alone was free to leave it pointing down the joint.
   */
  function pointUp(f, space) {
    var b0 = f.bones[0];
    b0.updateWorldMatrix(true, false);
    _tb.setFromMatrixPosition(b0.matrixWorld);
    effector(f, _tp);
    f.tip.updateWorldMatrix(true, false);
    _tt.setFromMatrixPosition(f.tip.matrixWorld);
    var axis = _tp.clone().sub(_tb);
    if (axis.lengthSq() < 1e-8) return;
    axis.normalize();
    // "Up the instrument" in world space, from the instrument's own frame.
    _up.set(0, 1, 0).transformDirection(space.matrixWorld);
    var cur = _tt.sub(_tb);
    cur.addScaledVector(axis, -cur.dot(axis));
    _th.copy(_up).addScaledVector(axis, -_up.dot(axis));
    if (cur.lengthSq() < 1e-10 || _th.lengthSq() < 1e-10) return;
    cur.normalize(); _th.normalize();
    var ang = Math.atan2(new THREE.Vector3().crossVectors(cur, _th).dot(axis), cur.dot(_th));
    // Most of the way, not all: a thumb pointing straight up the bore is as
    // wrong as one pointing down it.
    ang *= 0.35;
    _tq.setFromAxisAngle(axis, ang);
    b0.getWorldQuaternion(_tw);
    _tw.premultiply(_tq);
    b0.parent.getWorldQuaternion(_tq);
    b0.quaternion.copy(_tq.invert().multiply(_tw));
    b0.updateWorldMatrix(false, true);
  }

  /**
   * Where each key is touched, from the instrument (setAnchors). A finger
   * aims at the first of its keys that is down; with none down it hovers
   * over its home hole.
   */
  var keyAnchors = {};

  /** Which fingering keys close each finger, home key first. */
  var TRIGGERS = {
    index: which === 'left' ? ['L1', 'ThA', 'ThGs'] : ['R1', 'RS4'],
    middle: which === 'left' ? ['L2'] : ['R2'],
    ring: which === 'left' ? ['L3'] : ['R3'],
    pinky:
      which === 'left'
        ? ['LpE', 'LpF', 'LpFs', 'LpGs']
        : ['RpE', 'RpF', 'RpFs', 'RpGs'],
    thumb: which === 'left' ? ['T', 'REG'] : []
  };
  /** Keys a finger reaches for away from its home hole. */
  var HOME = {
    index: which === 'left' ? 'L1' : 'R1',
    middle: which === 'left' ? 'L2' : 'R2',
    ring: which === 'left' ? 'L3' : 'R3',
    pinky: null,
    thumb: which === 'left' ? 'T' : null
  };

  return {
    root: root,
    fingers: fingers,
    /** World position of the part of a finger that presses its key. */
    effector: effector,
    setAnchors: function (a) { keyAnchors = a || {}; },
    setActiveKeys: function (list) {
      var on = {};
      (list || []).forEach(function (k) { on[k] = true; });
      fingers.forEach(function (f) {
        // The right thumb never leaves the thumb rest.
        if (f.name === 'thumb' && which === 'right') { f.target = 1; f.aim = null; return; }
        var hit = TRIGGERS[f.name].filter(function (k) { return on[k]; })[0];
        f.target = hit ? 1 : 0;
        // The home hole wins when it is down too: the thumb covers its ring
        // and rolls onto the register key, it does not leave the ring.
        var home = HOME[f.name];
        var key = hit && hit !== home && !(home && on[home]) ? keyAnchors[hit] : null;
        f.aim = key ? key.reach || key : null;
        // The key this finger is actually working, for the debug report.
        f.aimId = key ? hit : hit ? home || hit : null;
        f.settled = false;
      });
    },
    update: function (dt, space) {
      if (!space) return;
      var k = Math.min(1, dt * 8);
      fingers.forEach(function (f) {
        var next = f.t + (f.target - f.t) * k;
        var moved = Math.abs(next - f.t) > 0.0015;
        f.t = next;
        var gap = HAND_FIT.padGap + (1 - f.t) * HAND_FIT.liftGap;
        _want.copy(holePoint(f.aim || f.hole, gap));
        // Glide between keys rather than teleporting the target.
        if (!f.goalLocal) f.goalLocal = _want.clone();
        var off = f.goalLocal.distanceTo(_want);
        if (off > 1e-4) {
          f.goalLocal.lerp(_want, Math.min(1, dt * 12));
          if (off > 0.002) moved = true;
        }
        if (!moved && f.settled) return;
        poseFinger(f, f.t);
        _goal.copy(f.goalLocal);
        space.localToWorld(_goal);
        correct(f, _goal);
        if (f.name === 'thumb' && which === 'left') pointUp(f, space);
        f.goalWorld = (f.goalWorld || new THREE.Vector3()).copy(_goal);
        f.settled = !moved;
      });
    }
  };
}

// --- renderer ---------------------------------------------------------------

var canvas = document.getElementById('c');
var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
// Phones are 3x; the old cap of 2 left the thin rods and rings jagged.
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
renderer.localClippingEnabled = true;
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

var scene = new THREE.Scene();
var pmrem = new THREE.PMREMGenerator(renderer);
var envSrc = makeEnvTexture();
scene.environment = pmrem.fromEquirectangular(envSrc).texture;
envSrc.dispose();
pmrem.dispose();

var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

// Most of the look comes from the environment's softboxes; these lights add
// direction, and a rim on each side so the black body has an edge on black.
scene.add(new THREE.AmbientLight(0x262936, 1.3));
var keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
keyLight.position.set(-5, 6, 9);
scene.add(keyLight);
var fillLight = new THREE.DirectionalLight(0xb8c8ff, 0.9);
fillLight.position.set(7, 2, 6);
scene.add(fillLight);
var rimWarm = new THREE.DirectionalLight(0xffb48a, 1.6);
rimWarm.position.set(-6, 3, -6);
scene.add(rimWarm);
var rimCool = new THREE.DirectionalLight(0xcfe0ff, 2.2);
rimCool.position.set(6, 4, -6);
scene.add(rimCool);

var model = buildClarinet();
scene.add(model.root);

// --- the clarinet family -------------------------------------------------------
//
// The B-flat soprano is the reference model as it comes. The A is the same
// instrument a little longer and the E-flat a good deal smaller, as in life.
// The bass is a different shape: it keeps the two keyed joints and swaps the
// barrel and mouthpiece for a curved silver neck, and the wooden bell for an
// upturned silver one on a floor peg. Those parts are built here.

/** A unit-Y lathe turned to run from `at` along `dir`. */
function alongDir(geo, at, dir) {
  var m = new THREE.Mesh(geo);
  m.position.copy(at);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return m;
}

function buildBassParts(bellTop, upperTop) {
  var g = new THREE.Group();
  var silver = new THREE.MeshStandardMaterial({ color: METAL_COLOR, roughness: 0.18, metalness: 1, envMapIntensity: 1.35 });
  var ebonite = new THREE.MeshPhysicalMaterial({ color: 0x0b0a0c, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.2 });
  var rubber = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9, metalness: 0 });
  function add(mesh, mat) { mesh.material = mat; g.add(mesh); return mesh; }
  function lathe(points) {
    return new THREE.LatheGeometry(points.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 64);
  }

  // Neck: a socket on the upper joint, then a tube that leans back to the player.
  add(new THREE.Mesh(lathe([[0.27, upperTop - 0.06], [0.275, upperTop + 0.10], [0.20, upperTop + 0.30], [0.125, upperTop + 0.42], [0.0, upperTop + 0.42]])), silver);
  var neckPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, upperTop + 0.30, 0),
    new THREE.Vector3(0, upperTop + 0.85, 0.02),
    new THREE.Vector3(0, upperTop + 1.30, -0.22),
    new THREE.Vector3(0, upperTop + 1.55, -0.70),
    new THREE.Vector3(0, upperTop + 1.72, -1.20)
  ]);
  add(new THREE.Mesh(new THREE.TubeGeometry(neckPath, 60, 0.115, 28, false)), silver);
  var neckEnd = neckPath.getPoint(1);
  var neckDir = neckPath.getTangent(1);
  // Mouthpiece and ligature on the end of the neck.
  add(alongDir(lathe([[0.0, -0.02], [0.15, -0.02], [0.165, 0.10], [0.165, 0.62], [0.150, 0.95], [0.095, 1.28], [0.035, 1.42], [0.0, 1.43]]), neckEnd, neckDir), ebonite);
  add(alongDir(lathe([[0.170, 0.30], [0.180, 0.32], [0.180, 0.62], [0.170, 0.64]]), neckEnd, neckDir), silver);

  // Bell: a ferrule under the lower joint, the bow, and the flare that points up and out.
  add(new THREE.Mesh(lathe([[0.0, bellTop - 0.36], [0.255, bellTop - 0.36], [0.285, bellTop - 0.22], [0.285, bellTop + 0.06], [0.25, bellTop + 0.08]])), silver);
  var bowPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, bellTop - 0.30, 0),
    new THREE.Vector3(0, bellTop - 0.95, 0.04),
    new THREE.Vector3(0, bellTop - 1.45, 0.42),
    new THREE.Vector3(0, bellTop - 1.50, 0.98),
    new THREE.Vector3(0, bellTop - 1.12, 1.46),
    new THREE.Vector3(0, bellTop - 0.55, 1.68)
  ]);
  add(new THREE.Mesh(new THREE.TubeGeometry(bowPath, 70, 0.255, 32, false)), silver);
  var bowEnd = bowPath.getPoint(1);
  var bowDir = bowPath.getTangent(1);
  var flare = add(alongDir(lathe([[0.255, -0.05], [0.27, 0.15], [0.33, 0.50], [0.45, 0.85], [0.64, 1.12], [0.80, 1.22], [0.83, 1.25], [0.80, 1.27]]), bowEnd, bowDir), silver);
  flare.material = silver.clone();
  flare.material.side = THREE.DoubleSide;

  // The peg the bass stands on.
  var pegTop = bowPath.getPoint(0.42);
  var peg = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 16)), silver);
  peg.position.set(0, pegTop.y - 0.85 - 0.2, pegTop.z);
  var foot = add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12)), rubber);
  foot.position.set(0, pegTop.y - 1.7 - 0.2, pegTop.z);
  return g;
}

var VARIANTS = {
  'bb-soprano': { scale: 1 },
  'a-soprano': { scale: 1.06, frame: 1.07 },
  'eb-sopranino': { scale: 0.74 },
  // Drawn far smaller than life next to the others, so it still fits a phone.
  'bass': { scale: 1, bass: true, lift: 0.9, frame: 1.22 }
};
var variant = VARIANTS['bb-soprano'];
var hostScale = 1;
var bassParts = null, bassFit = '';
var cutLow = new THREE.Plane(), cutHigh = new THREE.Plane();
// In model.root's space, where the instrument runs from -HEIGHT/2 to +HEIGHT/2.
var cutLowLocal = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BELL_TOP - HEIGHT / 2));
var cutHighLocal = new THREE.Plane(new THREE.Vector3(0, -1, 0), UPPER_TOP - HEIGHT / 2);

function applyVariant() {
  model.root.scale.setScalar(hostScale * variant.scale);
  // model.root is centred on the instrument's middle. The bass hangs lower
  // than its keyed joints (bow and peg), so it is lifted to sit in frame.
  model.root.position.y = (variant.lift || 0) * hostScale * variant.scale;
  // The bass keeps the keyed joints of whichever instrument is showing, so
  // its bell and neck go where that one's joints end.
  var j = model.joints();
  if (variant.bass && bassFit !== j.bell + ':' + j.upper) {
    if (bassParts) model.root.remove(bassParts);
    bassParts = buildBassParts(j.bell, j.upper);
    bassFit = j.bell + ':' + j.upper;
    // Built in the instrument's own heights (0 at the bell rim).
    bassParts.position.y = -HEIGHT / 2;
    model.root.add(bassParts);
  }
  if (bassParts) bassParts.visible = !!variant.bass;
  cutLowLocal.set(new THREE.Vector3(0, 1, 0), -(j.bell - HEIGHT / 2));
  cutHighLocal.set(new THREE.Vector3(0, -1, 0), j.upper - HEIGHT / 2);
  // Bands sit on the joints themselves; the margin hides the ones the bass's
  // own bell and neck sockets replace.
  model.setBodyCut(variant.bass ? { planes: [cutLow, cutHigh], low: j.bell + 0.05, high: j.upper - 0.05 } : null);
}

/** The clipping planes live in world space, so they follow the model as it turns. */
function updateCut() {
  if (!variant.bass) return;
  model.root.updateMatrixWorld();
  cutLow.copy(cutLowLocal).applyMatrix4(model.root.matrixWorld);
  cutHigh.copy(cutHighLocal).applyMatrix4(model.root.matrixWorld);
}

var activeKeysCache = [];

function report(stage, e) {
  if (window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'error', message: stage + ': ' + ((e && e.message) || e)
    }));
  }
}

function decodeB64(b64) {
  var bin = atob(b64);
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Fits the rigged hands to whichever instrument is showing. */
function loadHands(layout) {
  var b64 = window.__CLARINET_HAND__;
  if (!b64 || !window.__GLTFLoader__) return;
  try {
    var bytes = decodeB64(b64);
    var loader = new window.__GLTFLoader__();
    var built = {};
    ['left', 'right'].forEach(function (which) {
      // Parsed once per hand so each copy owns its own skeleton.
      loader.parse(bytes.buffer, '', function (gltf) {
        try {
          var h = buildRiggedHand(gltf.scene, which, layout);
          if (!h) { report('hand ' + which, new Error('bones missing')); return; }
          built[which] = h;
          if (built.left && built.right) model.attachRiggedHands(built);
        } catch (e) { report('hand ' + which, e); }
      }, function (e) { report('hand parse ' + which, e); });
    });
  } catch (e) { /* keep the procedural hands */ }
}

// The reference model goes in first so the hands can be fitted to its holes;
// without it (or if it fails) they fit the procedural instrument.
(function loadInstrument() {
  var b64 = window.__CLARINET_GLB__;
  if (!b64 || !window.__GLTFLoader__) { loadHands(null); return; }
  try {
    new window.__GLTFLoader__().parse(decodeB64(b64).buffer, '', function (gltf) {
      var layout = null;
      try {
        layout = model.useReference(gltf.scene);
        applyVariant();
      } catch (e) { report('reference model', e); }
      loadHands(layout);
    }, function (e) {
      report('reference parse', e);
      loadHands(null);
    });
  } catch (e) {
    report('reference model', e);
    loadHands(null);
  }
})();

var FRAMING = {
  full: { z: 20.5, targetY: 0, tilt: 0.04 },
  upper: { z: 13.2, targetY: 0.75, tilt: 0.06 },
  hero: { z: 17, targetY: 0.4, tilt: 0.18 },
  assembly: { z: 31, targetY: 0, tilt: 0.05 },
  // Close on the mouthpiece as assembly step 1 holds it (reed on, lifted clear
  // of the barrel), turned three-quarters so the reed faces the camera.
  mouthpiece: { z: 7.4, targetY: 6.75, tilt: 0.1, rotY: 2.3 },
  // Close on the upper joint's lower tenon cork, for the cork grease demo.
  cork: { z: 6.2, targetY: 4.53 - HEIGHT / 2 + 0.35, tilt: 0.16 },
  // Every key, register key to little-finger levers, fitted into the part of
  // the view no panel covers (see setViewInsets).
  keys: { fit: true, margin: 0.35, tilt: 0.04 }
};
/** Pixels of the view hidden under the host screen's panels. */
var viewInsets = { top: 0, bottom: 0 };

/**
 * Camera distance and aim that put the key span in the uncovered band. Solved
 * every frame, so it follows resizes, inset changes and the model swapping.
 */
function fitKeys(f) {
  var h = Math.max(1, window.innerHeight);
  var top = Math.min(0.6, viewInsets.top / h);
  var bottom = Math.min(0.75, viewInsets.bottom / h);
  var band = Math.max(0.2, 1 - top - bottom);
  var range = model.keyRange();
  var span = (range[1] - range[0]) + 2 * f.margin;
  var tanHalf = Math.tan(camera.fov * D2R / 2);
  // Keys and fingers stand proud of the bore, towards the camera, so they
  // project larger than the axis; back off by about that depth.
  var z = span / (band * 2 * tanHalf) + 1.0;
  // Width matters too on a wide, short band: keep the hands in frame.
  z = Math.max(z, 5.2 / (Math.max(0.3, camera.aspect) * 2 * tanHalf));
  var mid = (range[0] + range[1]) / 2;
  // Band centre measured from the middle of the screen, as a fraction of height.
  var off = (top + band / 2) - 0.5;
  return { z: z, targetY: mid + off * 2 * tanHalf * z };
}
var frame = FRAMING.full;
// Off until React Native says otherwise, so a screen that wants a fixed
// orientation does not spin away before its message arrives.
var autoRotate = false;
var rotY = 0, rotX = frame.tilt, targetRotY = 0, targetRotX = frame.tilt;

function resize() {
  var w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

var dragging = false, lastX = 0, lastY = 0;
// The host shows a "drag to rotate" hint until the first real drag (a tap
// doesn't count), so tell it once when that happens.
var dragReported = false, dragFromX = 0, dragFromY = 0;
canvas.addEventListener('pointerdown', function (e) {
  dragging = true; lastX = e.clientX; lastY = e.clientY;
  dragFromX = e.clientX; dragFromY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', function (e) {
  if (!dragging) return;
  if (!dragReported && Math.hypot(e.clientX - dragFromX, e.clientY - dragFromY) > 8 && window.ReactNativeWebView) {
    dragReported = true;
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'drag' }));
  }
  targetRotY += (e.clientX - lastX) * 0.008;
  targetRotX = Math.max(-0.5, Math.min(0.5, targetRotX + (e.clientY - lastY) * 0.005));
  lastX = e.clientX; lastY = e.clientY;
});
function endDrag() { dragging = false; }
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

window.__clarinet = {
  setActiveKeys: function (k) {
    activeKeysCache = k || [];
    model.setActiveKeys(activeKeysCache);
  },
  setFraming: function (name) {
    frame = FRAMING[name] || FRAMING.full;
    targetRotX = frame.tilt;
    // Each framing faces its own way (the front unless it says otherwise).
    // Turn there the short way round: auto-rotate may have wound rotY up by
    // many turns, and unwinding them all would spin the model.
    var want = frame.rotY || 0;
    var d = ((want - rotY) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    targetRotY = rotY + d;
  },
  setAutoRotate: function (v) { autoRotate = !!v; },
  /** How many pixels the host covers at the top and bottom of this view. */
  setViewInsets: function (top, bottom) {
    viewInsets = { top: Math.max(0, +top || 0), bottom: Math.max(0, +bottom || 0) };
  },
  /** Debug: frame an arbitrary distance and height. */
  setZoom: function (z, y) {
    frame = { z: +z || frame.z, targetY: +y || 0, tilt: frame.tilt };
  },
  /** Jumps the orbit to a fixed angle (radians); used by tests and debugging. */
  setView: function (y, x) {
    targetRotY = rotY = +y || 0;
    if (x !== undefined && x !== null) targetRotX = rotX = +x;
  },
  setHands: function (on) { model.setHands(on); },
  /** Debug overlay: key names, anchors, pivots and finger-to-key lines. */
  setDebug: function (on) { model.setDebug(!!on); },
  debugReport: function () { return model.debugReport(); },
  litKeys: function () { return model.litKeys(); },
  setModelScale: function (v) {
    hostScale = typeof v === 'number' && isFinite(v) && v > 0 ? v : 1;
    applyVariant();
  },
  /** Which member of the family to show: see VARIANTS. */
  setVariant: function (name) {
    variant = VARIANTS[name] || VARIANTS['bb-soprano'];
    applyVariant();
  },
  setAssemblyStep: function (i) { model.setAssemblyStep(i); },
  setDemo: function (name) { model.setDemo(name || null); }
};

var last = performance.now(), elapsed = 0;
function loop(now) {
  requestAnimationFrame(loop);
  // rAF stamps can trail performance.now() on the first frame; a negative
  // step would run every easing backwards.
  var dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  elapsed += dt;

  if (autoRotate && !dragging) targetRotY += dt * 0.18;
  rotY += (targetRotY - rotY) * Math.min(1, dt * 7);
  rotX += (targetRotX - rotX) * Math.min(1, dt * 7);
  model.root.rotation.y = rotY;
  model.root.rotation.x = rotX;
  model.update(dt, elapsed);
  updateCut();

  var view = frame.fit ? fitKeys(frame) : frame;
  // A longer instrument is framed from a little further back.
  camera.position.set(0, view.targetY, view.z * (frame.fit ? 1 : variant.frame || 1));
  camera.lookAt(0, view.targetY, 0);

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

if (window.ReactNativeWebView) {
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
}
