/**
 * Generates src/three/clarinetPage.ts — a self-contained HTML page with three.js
 * and the clarinet scene inlined, ready to hand to a WebView.
 *
 * Both sources are embedded as base64 so no escaping of the JS (backticks,
 * ${...}, quotes) can corrupt the generated template literal.
 *
 * Run: node scripts/build-clarinet-page.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let threeSrc = readFileSync(join(root, 'node_modules/three/build/three.cjs'), 'utf8');

// Minify when a bundler is on hand; the page ships as a string, so size matters.
const esbuild = join(root, 'node_modules/.bin/esbuild');
const terser = join(root, 'node_modules/.bin/terser');
const tmp = join(root, 'node_modules/.cache-three-min.js');
if (existsSync(esbuild)) {
  writeFileSync(tmp, threeSrc);
  threeSrc = execSync(`"${esbuild}" "${tmp}" --minify --format=cjs --platform=browser`, {
    maxBuffer: 64 * 1024 * 1024,
  }).toString();
} else if (existsSync(terser)) {
  writeFileSync(tmp, threeSrc);
  threeSrc = execSync(`"${terser}" "${tmp}" --compress --mangle`, {
    maxBuffer: 64 * 1024 * 1024,
  }).toString();
}

const sceneSrc = readFileSync(join(root, 'src/three/scene/clarinetScene.js'), 'utf8');

// GLTFLoader ships as an ES module importing from 'three'. The page runs it
// through `new Function`, so rewrite the module bindings into plain scope.
// GLTFLoader also pulls one helper out of BufferGeometryUtils; lift just that
// function across rather than dragging in the whole utils module.
const utilsSrc = readFileSync(
  join(root, 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js'),
  'utf8'
);
const helperStart = utilsSrc.indexOf('function toTrianglesDrawMode');
if (helperStart < 0) throw new Error('toTrianglesDrawMode not found in BufferGeometryUtils');
const helperEnd = utilsSrc.indexOf('\n}', helperStart) + 2;
const helperSrc = [
  'const toTrianglesDrawMode = (function () {',
  '  const { TriangleFanDrawMode, TriangleStripDrawMode, TrianglesDrawMode } = THREE;',
  utilsSrc.slice(helperStart, helperEnd),
  '  return toTrianglesDrawMode;',
  '})();',
].join('\n');

let loaderSrc = readFileSync(
  join(root, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js'),
  'utf8'
)
  .replace(/^import\s*\{([\s\S]*?)\}\s*from\s*'three';/m, 'const {$1} = THREE;\n' + helperSrc)
  .replace(/^import\s*\{\s*toTrianglesDrawMode\s*\}\s*from[^\n]*\n/m, '')
  .replace(/export\s*\{\s*GLTFLoader\s*\};?\s*$/m, 'return GLTFLoader;');

// `new Function` cannot take module syntax, so any surviving import is fatal.
const stray = loaderSrc.match(/^\s*(import|export)\s/m);
if (stray) throw new Error('GLTFLoader still has module syntax: ' + stray[0].trim());
if (!loaderSrc.includes('return GLTFLoader')) {
  throw new Error('GLTFLoader transform failed — check its import/export shape');
}

// An optional hand-authored model. Absent, the page falls back to the
// procedural instrument, which is also what the assembly tutorial needs.
const glbPath = join(root, 'assets/clarinet.glb');
const glbB64 = existsSync(glbPath) ? readFileSync(glbPath).toString('base64') : '';
console.log(glbB64 ? `embedding assets/clarinet.glb (${(glbB64.length / 1024 / 1.37).toFixed(0)}KB)` : 'no assets/clarinet.glb — procedural model only');

// Optional hand mesh. Without it the page falls back to procedural hands.
const handPath = join(root, 'assets/hand.glb');
const handB64 = existsSync(handPath) ? readFileSync(handPath).toString('base64') : '';
console.log(handB64 ? `embedding assets/hand.glb (${(handB64.length / 1024 / 1.37).toFixed(0)}KB)` : 'no assets/hand.glb — procedural hands');

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<style>
  html { margin: 0; height: 100%; overflow: hidden; background: transparent; }
  /* Transparent over the host screen, with a faint cool glow behind the
     instrument so a black clarinet has an outline on a black screen. */
  body {
    margin: 0; height: 100%; overflow: hidden;
    background: radial-gradient(ellipse 62% 46% at 50% 46%, rgba(96,110,160,0.26), rgba(40,46,72,0.10) 58%, rgba(0,0,0,0) 80%);
  }
  #c { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
(function () {
  function decode(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  function report(stage, e) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'error',
        message: stage + ': ' + String((e && e.message) || e)
      }));
    }
  }
  try {
    var mod = { exports: {} };
    (new Function('module', 'exports', decode("__THREE__")))(mod, mod.exports);
    var THREE = mod.exports;
    try {
      window.__GLTFLoader__ = (new Function('THREE', decode("__LOADER__")))(THREE);
    } catch (e) { report('gltfloader', e); }
    window.__CLARINET_GLB__ = "__MODEL__";
    window.__CLARINET_HAND__ = "__HAND__";
    try {
      (new Function('THREE', decode("__SCENE__")))(THREE);
    } catch (e) { report('scene', e); }
  } catch (e) { report('three', e); }
})();
</script>
</body>
</html>`
  .replace('__THREE__', b64(threeSrc))
  .replace('__LOADER__', b64(loaderSrc))
  .replace('__SCENE__', b64(sceneSrc))
  .replace('__MODEL__', glbB64)
  .replace('__HAND__', handB64);

const out = `/* eslint-disable */
// GENERATED FILE — do not edit.
// Run \`node scripts/build-clarinet-page.mjs\` after changing
// src/three/scene/clarinetScene.js.

export const CLARINET_PAGE_HTML = ${JSON.stringify(html)};
`;

writeFileSync(join(root, 'src/three/clarinetPage.ts'), out);
console.log('wrote src/three/clarinetPage.ts', (out.length / 1024).toFixed(0) + 'KB');
