/**
 * Development only: a tiny control server for driving the dev build on a
 * simulator from the terminal (the app side is src/dev/remote.ts).
 *
 *   node scripts/dev-remote.mjs
 *   curl -X POST --data '{"type":"nav","screen":"Paywall"}' http://127.0.0.1:8799/set
 *   curl -X POST --data '{"type":"tab","screen":"Library"}' http://127.0.0.1:8799/set
 *   curl -X POST --data '{"type":"state","patch":{"level":"pro"}}' http://127.0.0.1:8799/set
 *   xcrun simctl io booted screenshot shot.png
 *
 * Command types: nav, tab, back, reset, state, storage, reload.
 */
import http from 'node:http';
let cmd = { seq: 0 };
let ack = 0; let report = null;
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/cmd') { res.setHeader('content-type', 'application/json'); if (u.searchParams.get('ack')) ack = +u.searchParams.get('ack'); return res.end(JSON.stringify(cmd)); }
  if (u.pathname === '/set') { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { cmd = { ...JSON.parse(b || '{}'), seq: cmd.seq + 1 }; res.end(String(cmd.seq)); }); return; }
  if (u.pathname === '/report') { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { report = b; res.end('ok'); }); return; }
  if (u.pathname === '/ack') return res.end(JSON.stringify({ ack, seq: cmd.seq, report }));
  res.end('ok');
}).listen(8799, '127.0.0.1');
