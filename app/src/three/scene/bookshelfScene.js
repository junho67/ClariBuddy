/* eslint-disable */
/**
 * Browser-side bookshelf: the library's scores as cloth-bound books.
 *
 * Adapted from "Newsletter Bookshelf" by Harsh Jadhav (componentry.dev),
 * MIT License, Copyright (c) 2026 Harsh Jadhav — rewritten from React Three
 * Fiber into a plain three.js script so it runs in the app's WebView like the
 * clarinet scene does, and trimmed for phones: one paper texture shared by
 * every book, and a book's cover art drawn only when it is taken off the shelf.
 *
 * Receives `THREE` and `RoundedBoxGeometry` from its caller.
 *
 * Public API, called from React Native via injectJavaScript:
 *   window.__shelf.setBooks([{ id, title, subtitle, badge, color?, icon? }])
 *   window.__shelf.select(id | null)
 *
 * Messages to React Native:
 *   { type: 'ready' }
 *   { type: 'select', id }     a book was tapped and is now out
 *   { type: 'open', id }       the book that was out was tapped again
 *   { type: 'deselect' }       tapped the empty shelf
 *   { type: 'drag' }           first real drag, for the hint
 */

function post(msg) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
}

// Cloth colours chosen to read on the app's black background.
var PALETTE = ['#7a1f2b', '#1d2f5c', '#1f4d3a', '#e8dcc0', '#c99a2e', '#4a2d5c', '#2b2b30', '#9c3d1e', '#355e7a', '#f2ead8', '#5b6b2f', '#16161a'];

function hash(input) {
  var value = 2166136261;
  for (var i = 0; i < input.length; i++) {
    value ^= input.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function seeded(seed) {
  var value = seed >>> 0;
  return function () {
    value += 0x6d2b79f5;
    var next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function luminance(hex) {
  var c = parseInt(hex.slice(1), 16);
  function ch(v) {
    var n = v / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  }
  return ch((c >> 16) & 255) * 0.2126 + ch((c >> 8) & 255) * 0.7152 + ch(c & 255) * 0.0722;
}

function layout(items) {
  var cursor = 0;
  return items.map(function (item) {
    var random = seeded(hash(item.id));
    var color = item.color || PALETTE[Math.floor(random() * PALETTE.length)];
    var width = 0.34 + random() * 0.3;
    var bookHeight = 3.65 + (random() * 2 - 1) * 0.22;
    var foil = luminance(color) < 0.4 ? '#f2ead8' : '#2a1d14';
    if (random() < 0.14) cursor += 0.2;
    var x = cursor + width / 2;
    cursor += width + 0.065;
    return {
      id: item.id, title: item.title, subtitle: item.subtitle || '', badge: item.badge || '', icon: item.icon || '',
      x: x, width: width, bookHeight: bookHeight, depth: bookHeight * 0.67,
      motif: Math.floor(random() * 8), color: color, foil: foil
    };
  });
}

// ---------- textures ----------

function drawMotif(g, motif, x, y, size, color, icon) {
  // The song's own picture (a 24-unit SVG path) when it has one.
  if (icon && window.Path2D) {
    g.save();
    g.translate(x, y);
    g.scale(size / 24, size / 24);
    g.fillStyle = color;
    g.fill(new Path2D(icon));
    g.restore();
    return;
  }
  g.save();
  g.translate(x + size / 2, y + size / 2);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = Math.max(2, size * 0.035);
  var i;
  if (motif === 0) {
    for (i = -2; i <= 2; i++) { g.beginPath(); g.arc(0, 0, size * (0.12 + i * 0.035), 0, Math.PI * 2); g.stroke(); }
  } else if (motif === 1) {
    g.rotate(Math.PI / 4);
    for (i = -1; i <= 1; i++) g.strokeRect(-size * (0.24 + i * 0.055), -size * (0.24 + i * 0.055), size * (0.48 + i * 0.11), size * (0.48 + i * 0.11));
  } else if (motif === 2) {
    // A note head and stem: this is a music shelf.
    g.beginPath(); g.ellipse(-size * 0.06, size * 0.2, size * 0.16, size * 0.11, -0.4, 0, Math.PI * 2); g.fill();
    g.fillRect(size * 0.07, -size * 0.36, size * 0.05, size * 0.58);
  } else if (motif === 3) {
    g.beginPath();
    for (i = 0; i < 12; i++) {
      var r = i % 2 ? size * 0.17 : size * 0.35;
      var a = -Math.PI / 2 + (i * Math.PI) / 6;
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.stroke();
  } else if (motif === 4) {
    for (var row = -2; row <= 2; row++) for (var col = -2; col <= 2; col++) {
      if ((row + col) % 2 === 0) { g.beginPath(); g.arc(col * size * 0.13, row * size * 0.13, size * 0.035, 0, Math.PI * 2); g.fill(); }
    }
  } else if (motif === 5) {
    for (i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(-size * 0.34, i * size * 0.12);
      g.bezierCurveTo(-size * 0.12, i * size * 0.12 - size * 0.11, size * 0.12, i * size * 0.12 + size * 0.11, size * 0.34, i * size * 0.12);
      g.stroke();
    }
  } else if (motif === 6) {
    g.beginPath(); g.moveTo(0, -size * 0.37); g.lineTo(size * 0.34, size * 0.28); g.lineTo(-size * 0.34, size * 0.28); g.closePath(); g.stroke();
    g.beginPath(); g.arc(0, size * 0.02, size * 0.11, 0, Math.PI * 2); g.fill();
  } else {
    g.rotate(Math.PI / 4);
    g.fillRect(-size * 0.035, -size * 0.36, size * 0.07, size * 0.72);
    g.fillRect(-size * 0.36, -size * 0.035, size * 0.72, size * 0.07);
    g.beginPath(); g.arc(0, 0, size * 0.25, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
}

function noise(g, w, h, seed) {
  var img = g.getImageData(0, 0, w, h);
  var random = seeded(seed);
  for (var o = 0; o < img.data.length; o += 4) {
    var n = (random() - 0.5) * 5;
    img.data[o] = Math.max(0, Math.min(255, img.data[o] + n));
    img.data[o + 1] = Math.max(0, Math.min(255, img.data[o + 1] + n));
    img.data[o + 2] = Math.max(0, Math.min(255, img.data[o + 2] + n));
  }
  g.putImageData(img, 0, 0);
}

function weave(g, w, h, seed) {
  var random = seeded(seed);
  g.save();
  g.lineCap = 'round';
  g.globalCompositeOperation = 'multiply';
  for (var x = 0.5; x < w; x += 3) {
    g.strokeStyle = 'rgba(18,16,14,' + (0.03 + random() * 0.035) + ')';
    g.lineWidth = 0.35 + random() * 0.3;
    g.beginPath(); g.moveTo(x + (random() - 0.5) * 0.5, 0); g.lineTo(x + (random() - 0.5) * 0.5, h); g.stroke();
  }
  g.globalCompositeOperation = 'screen';
  for (var y = 0.5; y < h; y += 3) {
    g.strokeStyle = 'rgba(255,248,232,' + (0.035 + random() * 0.03) + ')';
    g.lineWidth = 0.3 + random() * 0.25;
    g.beginPath(); g.moveTo(0, y + (random() - 0.5) * 0.5); g.lineTo(w, y + (random() - 0.5) * 0.5); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  var edge = g.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, 'rgba(0,0,0,.16)');
  edge.addColorStop(0.045, 'rgba(0,0,0,.025)');
  edge.addColorStop(0.5, 'rgba(255,255,255,.025)');
  edge.addColorStop(0.955, 'rgba(0,0,0,.025)');
  edge.addColorStop(1, 'rgba(0,0,0,.18)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  g.restore();
}

function canvasTexture(canvas) {
  var t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** One page-edge texture for every book. */
function paperTexture() {
  var c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  var g = c.getContext('2d');
  var random = seeded(7);
  g.fillStyle = '#eee9dc';
  g.fillRect(0, 0, c.width, c.height);
  noise(g, c.width, c.height, 11);
  for (var y = 0.5; y < c.height; y += 2) {
    var warm = Math.floor(116 + random() * 35);
    g.strokeStyle = 'rgba(' + warm + ',' + (warm - 6) + ',' + (warm - 17) + ',' + (0.09 + random() * 0.1) + ')';
    g.lineWidth = random() > 0.94 ? 1 : 0.42;
    g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y + (random() - 0.5) * 0.8); g.stroke();
  }
  var edge = g.createLinearGradient(0, 0, c.width, 0);
  edge.addColorStop(0, 'rgba(96,72,42,.2)');
  edge.addColorStop(0.5, 'rgba(255,255,255,.16)');
  edge.addColorStop(1, 'rgba(96,72,42,.18)');
  g.fillStyle = edge;
  g.fillRect(0, 0, c.width, c.height);
  return canvasTexture(c);
}

function wrapLines(g, text, maxW) {
  var words = text.split(/\s+/), lines = [], line = '';
  for (var i = 0; i < words.length; i++) {
    var next = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(next).width < maxW || !line) line = next;
    else { lines.push(line); line = words[i]; }
  }
  if (line) lines.push(line);
  return lines;
}

function faceTexture(book, face) {
  var c = document.createElement('canvas');
  c.width = face === 'cover' ? 384 : 96;
  c.height = 576;
  var g = c.getContext('2d');
  g.fillStyle = book.color;
  g.fillRect(0, 0, c.width, c.height);
  noise(g, c.width, c.height, hash(book.id + face + 'n'));
  weave(g, c.width, c.height, hash(book.id + face + 'w'));
  g.fillStyle = book.foil;
  g.textBaseline = 'top';
  g.shadowColor = 'rgba(0,0,0,.3)';
  g.shadowBlur = 1.2;
  g.shadowOffsetX = 0.6;
  g.shadowOffsetY = 0.8;

  if (face === 'cover') {
    var m = 42;
    g.font = '500 15px ui-monospace, Menlo, monospace';
    g.fillText(book.subtitle.toUpperCase().slice(0, 34), m, 44);
    g.font = '700 40px Georgia, serif';
    var lines = wrapLines(g, book.title, c.width - m * 2).slice(0, 5);
    lines.forEach(function (t, i) { g.fillText(t, m, 130 + i * 46); });
    g.fillRect(m, 130 + lines.length * 46 + 16, 70, 4);
    drawMotif(g, book.motif, 232, 378, 100, book.foil, book.icon);
    g.font = '700 14px ui-monospace, Menlo, monospace';
    g.fillText(book.badge.toUpperCase(), m, 500);
    g.fillText('CLARIBUDDY', m, 522);
  } else {
    var grad = g.createLinearGradient(0, 0, c.width, 0);
    grad.addColorStop(0, 'rgba(0,0,0,.28)');
    grad.addColorStop(0.18, 'rgba(0,0,0,0)');
    grad.addColorStop(0.82, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,.28)');
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = book.foil;
    g.fillRect(16, 20, c.width - 32, 3);
    g.fillRect(16, 528, c.width - 32, 3);
    g.save();
    g.translate(c.width / 2, 44);
    g.rotate(Math.PI / 2);
    g.font = '700 28px Georgia, serif';
    g.fillText(book.title.length > 30 ? book.title.slice(0, 28) + '…' : book.title, 0, 10);
    g.restore();
    drawMotif(g, book.motif, 22, 460, 52, book.foil, book.icon);
  }
  return canvasTexture(c);
}

// ---------- scene ----------

var canvas = document.getElementById('c');
var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
camera.position.set(0, 2.65, 10);

scene.add(new THREE.AmbientLight(0xffffff, 1.3));
scene.add(new THREE.HemisphereLight(0xfff3e0, 0x2a1d14, 1.1));
var sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(5, 8, 7);
scene.add(sun);
// Warm light from below-front, so the shelf glows like a lit bookcase.
var lamp = new THREE.PointLight(0xffd23f, 6, 9, 2);
lamp.position.set(0, 0.6, 3);
scene.add(lamp);

var paper = paperTexture();
var shelfGroup = new THREE.Group();
scene.add(shelfGroup);
var books = [];       // { data, group, mesh, materials, coverReady }
var plank = null;

var cameraX = 0, cameraTarget = 0;
var selected = -1;
var selectedAt = 0;
var orbit = { yaw: 0, pitch: 0 };

function damp(cur, target, speed, dt) { return cur + (target - cur) * (1 - Math.exp(-speed * dt)); }

function clearBooks() {
  books.forEach(function (b) {
    shelfGroup.remove(b.group);
    b.mesh.geometry.dispose();
    b.materials.forEach(function (m) { if (m.map && m.map !== paper) m.map.dispose(); m.dispose(); });
  });
  books = [];
  if (plank) { shelfGroup.remove(plank); plank.geometry.dispose(); plank.material.dispose(); plank = null; }
}

function makeBook(data) {
  var geo = new RoundedBoxGeometry(data.width, data.bookHeight, data.depth, 2, Math.min(data.width, 0.09));
  var cloth = function (map) {
    return new THREE.MeshStandardMaterial({ color: map ? 0xffffff : data.color, map: map || null, roughness: 0.82, metalness: 0.015 });
  };
  var page = function (tint) {
    return new THREE.MeshStandardMaterial({ map: paper, color: tint, roughness: 0.94 });
  };
  // Box faces: +x cover, -x back, +y top, -y bottom, +z spine, -z fore-edge.
  // The spine starts as plain cloth; its lettering is drawn when it first
  // comes into view (ensureSpine), so a shelf of a hundred books opens fast.
  var materials = [cloth(null), cloth(null), page(0xf1eadc), page(0xece3d3), cloth(null), page(0xf3eadc)];
  var mesh = new THREE.Mesh(geo, materials);
  var group = new THREE.Group();
  group.add(mesh);
  group.position.set(data.x, data.bookHeight / 2, 0);
  group.userData.index = books.length;
  mesh.userData.index = books.length;
  shelfGroup.add(group);
  return { data: data, group: group, mesh: mesh, materials: materials, coverReady: false, spineReady: false };
}

function ensureSpine(b) {
  if (b.spineReady) return;
  b.spineReady = true;
  b.materials[4].map = faceTexture(b.data, 'spine');
  b.materials[4].color.set(0xffffff);
  b.materials[4].needsUpdate = true;
}

function setBooks(items) {
  clearBooks();
  var laid = layout(items || []);
  laid.forEach(function (d) { books.push(makeBook(d)); });
  var last = laid.length ? laid[laid.length - 1] : null;
  var span = last ? last.x + last.width / 2 + 0.6 : 2;
  plank = new THREE.Mesh(
    new THREE.BoxGeometry(span + 1.2, 0.16, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.7, metalness: 0.05 })
  );
  plank.position.set(span / 2 - 0.6, -0.08, -0.2);
  shelfGroup.add(plank);
  selected = -1;
  var b = bounds();
  cameraTarget = cameraX = b.min;
}

function bounds() {
  if (!books.length) return { min: 0, max: 0, span: 6 };
  var first = books[0].data.x, last = books[books.length - 1].data.x;
  var visible = 2 * 10 * Math.tan((35 * Math.PI) / 360) * camera.aspect;
  var inset = visible * 0.36;
  var min = Math.min(last / 2, first + inset);
  var max = Math.max(last / 2, last - inset);
  return max <= min ? { min: last / 2, max: last / 2, span: visible } : { min: min, max: max, span: visible };
}

function moveCamera(x) {
  var b = bounds();
  cameraTarget = Math.max(b.min, Math.min(b.max, x));
}

function ensureCover(b) {
  if (b.coverReady) return;
  b.coverReady = true;
  b.materials[0].map = faceTexture(b.data, 'cover');
  b.materials[0].color.set(0xffffff);
  b.materials[0].needsUpdate = true;
}

function select(index) {
  if (index === selected) return;
  selected = index;
  orbit = { yaw: 0, pitch: 0 };
  if (index >= 0) {
    ensureCover(books[index]);
    selectedAt = performance.now();
    moveCamera(books[index].data.x);
  }
}

// ---------- input ----------

var gesture = null, dragReported = false;
var raycaster = new THREE.Raycaster();
var ndc = new THREE.Vector2();

function hit(clientX, clientY) {
  var r = canvas.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  var hits = raycaster.intersectObjects(books.map(function (b) { return b.mesh; }), false);
  return hits.length ? hits[0].object.userData.index : -1;
}

// Shelf units per second left over from a flick; it glides and slows down.
var fling = 0;

canvas.addEventListener('pointerdown', function (e) {
  fling = 0;
  gesture = { mode: 'pending', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), v: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', function (e) {
  if (!gesture) return;
  var dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
  if (gesture.mode === 'pending' && Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) > 7) {
    gesture.mode = selected >= 0 ? 'orbit' : 'drag';
    if (!dragReported) { dragReported = true; post({ type: 'drag' }); }
  }
  if (gesture.mode === 'drag') {
    moveCamera(cameraTarget - dx * 0.012);
    var now = performance.now(), dt = Math.max(1, now - gesture.t) / 1000;
    gesture.v = gesture.v * 0.6 + ((-dx * 0.012) / dt) * 0.4;
    gesture.t = now;
  } else if (gesture.mode === 'orbit') {
    orbit.yaw = Math.max(-0.62, Math.min(0.62, orbit.yaw + dx * 0.006));
    orbit.pitch = Math.max(-0.28, Math.min(0.28, orbit.pitch + dy * 0.004));
  }
  gesture.x = e.clientX; gesture.y = e.clientY;
});
function endGesture(e) {
  var g = gesture;
  gesture = null;
  // Let go mid-swipe: keep gliding, unless the finger had stopped.
  if (g && g.mode === 'drag' && performance.now() - g.t < 80) fling = Math.max(-40, Math.min(40, g.v));
  if (!g || g.mode !== 'pending') return;
  // A tap: take a book out, open the one that's out, or put it back.
  var i = hit(e.clientX, e.clientY);
  if (i >= 0 && i === selected) post({ type: 'open', id: books[i].data.id });
  else if (i >= 0) { select(i); post({ type: 'select', id: books[i].data.id }); }
  else if (selected >= 0) { select(-1); post({ type: 'deselect' }); }
}
canvas.addEventListener('pointerup', endGesture);
canvas.addEventListener('pointercancel', function () { gesture = null; });

// ---------- loop ----------

function resize() {
  var w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  moveCamera(cameraTarget);
}
window.addEventListener('resize', resize);
resize();

var last = performance.now();
function loop(now) {
  var dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (Math.abs(fling) > 0.05) {
    var before = cameraTarget;
    moveCamera(cameraTarget + fling * dt);
    fling = cameraTarget === before ? 0 : fling * Math.exp(-2.6 * dt);
  } else fling = 0;
  cameraX = damp(cameraX, cameraTarget, 8, dt);
  // Letter the spines in view and just beyond, a few per frame.
  var reach = bounds().span * 0.75, lettered = 0;
  for (var k = 0; k < books.length && lettered < 6; k++) {
    var bk = books[k];
    if (!bk.spineReady && Math.abs(bk.data.x - cameraX) < reach) { ensureSpine(bk); lettered++; }
  }
  camera.position.x = cameraX;
  camera.lookAt(cameraX, 1.88, 0);
  lamp.position.x = cameraX;

  var t = (now - selectedAt) / 1000;
  books.forEach(function (b, i) {
    var g = b.group, d = b.data, on = i === selected;
    // Out: lifted towards the camera and turned to show the cover, swaying.
    var tx = on ? cameraX : d.x;
    var ty = on ? 2.06 : d.bookHeight / 2;
    var tz = on ? 1.8 : 0;
    var ry = on ? -Math.PI / 2 + orbit.yaw + Math.sin(t * 0.85) * 0.3 : 0;
    var rx = on ? orbit.pitch + Math.sin(t * 0.55) * 0.04 : 0;
    var speed = on ? 6 : 9;
    g.position.x = damp(g.position.x, tx, speed, dt);
    g.position.y = damp(g.position.y, ty, speed, dt);
    g.position.z = damp(g.position.z, tz, on ? 5 : 9, dt);
    g.rotation.y = damp(g.rotation.y, ry, speed, dt);
    g.rotation.x = damp(g.rotation.x, rx, speed, dt);
    // The book that's out draws over its neighbours as it leaves the row.
    b.mesh.renderOrder = on ? 10 : 0;
  });

  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

window.__shelf = {
  setBooks: setBooks,
  select: function (id) {
    if (id === null || id === undefined) { select(-1); return; }
    for (var i = 0; i < books.length; i++) if (books[i].data.id === id) { select(i); return; }
  }
};
post({ type: 'ready' });
