/**
 * Cuts the mascot out of its cream background.
 *
 * Flood-fills from the image border through pixels close to the background
 * colour, so the cream on the face and belly (enclosed by outline) survives.
 * Pixels on the boundary get partial alpha for a soft edge.
 *
 * Run: node scripts/cutout-mascot.cjs <in.png> <out.png>
 */
const Jimp = require('jimp-compact');
const [, , src, out] = process.argv;

const HARD = 48; // within this distance of the background: fully transparent (takes the pale floor shadow too)
const SOFT = 95; // between HARD and SOFT on the boundary: partly transparent

Jimp.read(src).then((im) => {
  const { width: w, height: h, data } = im.bitmap;
  const at = (x, y) => (y * w + x) * 4;
  // Background colour: average of the four corners.
  const corners = [at(1, 1), at(w - 2, 1), at(1, h - 2), at(w - 2, h - 2)];
  const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + data[i + c], 0) / 4);
  const dist = (i) => Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);

  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push([x, 0], [x, h - 1]);
  for (let y = 0; y < h; y++) stack.push([0, y], [w - 1, y]);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const k = y * w + x;
    if (seen[k]) continue;
    const i = k * 4;
    const d = dist(i);
    if (d > SOFT) continue;
    seen[k] = 1;
    if (d <= HARD) {
      data[i + 3] = 0;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    } else {
      // Edge: fade, and pull the colour away from the cream it was blended with.
      const a = (d - HARD) / (SOFT - HARD);
      data[i + 3] = Math.round(255 * a);
      for (let c = 0; c < 3; c++) {
        data[i + c] = Math.max(0, Math.min(255, Math.round((data[i + c] - bg[c] * (1 - a)) / Math.max(a, 0.05))));
      }
    }
  }
  return im.autocrop({ cropOnlyFrames: false, tolerance: 0.001 }).writeAsync(out);
}).then(() => console.log('wrote', out));
