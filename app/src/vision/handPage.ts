/**
 * The finger camera: a self-contained page that opens the front camera, runs
 * MediaPipe's hand landmarker on every frame, and posts the landmarks back.
 *
 * Runs in a WebView on device and an iframe on web (see HtmlView). The page
 * does no grading — fingerModel.ts does that on the app side — it only sorts
 * the two hands into left/right and draws whatever marks it is sent.
 *
 * MediaPipe's runtime and model are included in the app binary on first open
 * (about 30 MB including both WASM variants), so this needs a network
 * connection only in development; the release app works offline.
 *
 * Messages out (JSON):
 *   {type:'status', state:'loading'|'ready'|'error', message?}
 *   {type:'frame', t, L, R}   L/R: {world:[[x,y,z]x21], image:[[x,y]x21], aspect} | null
 *
 * Calls in:
 *   window.__fingercam.setMarks({L1:'ok'|'wrong'|'ungraded'|'unseen', L2:..., ...})
 */

import type { VisionBootAssets } from './bundledAssets';

const scriptString=(value:string)=>JSON.stringify(value).replaceAll('<','\\u003c');
export function createHandPage(assets: VisionBootAssets) { return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #000; }
  /* Mirrored, like a mirror, so moving a finger moves it on the same side. */
  video, canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
  #fc-msg {
    position: absolute; left: 0; right: 0; bottom: 10px; text-align: center;
    font: 600 12px Figtree, -apple-system, system-ui, sans-serif; color: #F2F4F7;
    text-shadow: 0 1px 3px rgba(0,0,0,.8); pointer-events: none;
  }
</style>
</head>
<body>
<!-- Hyphenated ids: a plain id like "dbg" or "out" becomes a window global
     and shadows the helpers MediaPipe's wasm loader looks up by name. -->
<video id="fc-video" playsinline muted autoplay></video>
<canvas id="fc-canvas"></canvas>
<div id="fc-msg">Starting camera…</div>
<script type="module">
const post = (o) => {
  const s = JSON.stringify(o);
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
};
const msg = document.getElementById('fc-msg');
const video = document.getElementById('fc-video');
const canvas = document.getElementById('fc-canvas');
const ctx = canvas.getContext('2d');
const say = (t) => { msg.textContent = t || ''; };

let marks = {};
window.__fingercam = {
  setMarks: (m) => { marks = m || {}; },
};

// Landmark index of each finger's tip, per hand, for drawing the marks.
const TIP = { L: { L1: 8, L2: 12, L3: 16, Lp: 20 }, R: { R1: 8, R2: 12, R3: 16, Rp: 20 } };
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
const COLOR = { ok: '#3DD68C', wrong: '#FF5A5F', ungraded: '#667085', unseen: '#667085' };

async function boot() {
  post({ type: 'status', state: 'loading' });
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    say("Can't open the camera");
    post({ type: 'status', state: 'error', message: 'camera: ' + (e && e.name || e) });
    return;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});

  say('Loading hand tracking…');
  let landmarker;
  try {
    const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
    const moduleUrl = URL.createObjectURL(new Blob([${scriptString(assets.runtime)}], {type:'text/javascript'}));
    const vision = await import(moduleUrl);
    const simd = await vision.FilesetResolver.isSimdSupported();
    const pendingWasm = new Promise(resolve => { window.__supplyVisionWasm = resolve; });
    post({type:'wasmRequest',simd});
    const wasm = decode(await pendingWasm);
    delete window.__supplyVisionWasm;
    const loader = simd ? ${scriptString(assets.simdLoader)} : ${scriptString(assets.nosimdLoader)};
    const files = {
      wasmLoaderPath:URL.createObjectURL(new Blob([loader],{type:'text/javascript'})),
      wasmBinaryPath:URL.createObjectURL(new Blob([wasm],{type:'application/wasm'})),
    };
    const opts = (delegate) => ({
      baseOptions: {
        modelAssetBuffer: decode(${scriptString(assets.model)}),
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    // GPU when the WebView has WebGL2 for it, CPU otherwise.
    try {
      landmarker = await vision.HandLandmarker.createFromOptions(files, opts('GPU'));
    } catch (_) {
      landmarker = await vision.HandLandmarker.createFromOptions(files, opts('CPU'));
    }
  } catch (e) {
    stream?.getTracks().forEach(track=>track.stop());video.srcObject=null;
    say("Couldn't open the bundled hand tracker");
    post({ type: 'status', state: 'error', message: 'model: ' + (e && e.message || e) });
    return;
  }
  say('');
  post({ type: 'status', state: 'ready' });

  let lastVideoTime = -1;
  const loop = () => {
    requestAnimationFrame(loop);
    if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    if (canvas.width !== video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    const res = landmarker.detectForVideo(video, performance.now());
    const hands = (res.landmarks || []).map((lm, i) => ({
      image: lm.map((p) => [p.x, p.y]),
      world: (res.worldLandmarks[i] || []).map((p) => [p.x, p.y, p.z]),
      label: res.handedness && res.handedness[i] && res.handedness[i][0] ? res.handedness[i][0].categoryName : '',
    }));
    const sorted = sortHands(hands);
    draw(sorted);
    post({ type: 'frame', t: Date.now(), L: strip(sorted.L), R: strip(sorted.R) });
  };
  loop();
}

const strip = (h) => (h ? { world: h.world, image: h.image, aspect: video.videoWidth / video.videoHeight } : null);
const knuckleY = (h) => (h.image[0][1] + h.image[5][1] + h.image[9][1] + h.image[17][1]) / 4;

/**
 * Left hand plays the upper joint, so with the instrument held in front of the
 * player the upper hand on screen is the left one. That holds whichever way
 * the video is mirrored, which the model's own handedness label does not.
 * With only one hand in frame, fall back to the label — swapped, because the
 * model assumes mirrored input and camera frames arrive unmirrored.
 */
let lastSplitY = null;
function sortHands(hands) {
  if (hands.length >= 2) {
    const [a, b] = hands.slice(0, 2).sort((x, y) => knuckleY(x) - knuckleY(y));
    lastSplitY = (knuckleY(a) + knuckleY(b)) / 2;
    return { L: a, R: b };
  }
  if (hands.length === 1) {
    const h = hands[0];
    if (lastSplitY !== null) return knuckleY(h) < lastSplitY ? { L: h, R: null } : { L: null, R: h };
    return h.label === 'Right' ? { L: h, R: null } : { L: null, R: h };
  }
  return { L: null, R: null };
}

function draw(sorted) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const W = canvas.width, H = canvas.height;
  for (const side of ['L', 'R']) {
    const h = sorted[side];
    if (!h) continue;
    ctx.lineWidth = Math.max(2, W / 400);
    ctx.strokeStyle = 'rgba(242,244,247,0.55)';
    ctx.beginPath();
    for (const [a, b] of BONES) {
      ctx.moveTo(h.image[a][0] * W, h.image[a][1] * H);
      ctx.lineTo(h.image[b][0] * W, h.image[b][1] * H);
    }
    ctx.stroke();
    for (const [finger, idx] of Object.entries(TIP[side])) {
      const m = marks[finger];
      const [x, y] = h.image[idx];
      ctx.beginPath();
      ctx.arc(x * W, y * H, Math.max(6, W / 90), 0, Math.PI * 2);
      ctx.fillStyle = COLOR[m] || 'rgba(242,244,247,0.8)';
      ctx.fill();
    }
  }
}

boot();
</script>
</body>
</html>
`;
}
