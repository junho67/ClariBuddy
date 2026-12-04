import { WebSocketServer } from 'ws';
import { sessionFor } from './auth.mjs';

const ADJ = ['Nutty','Fluffy','Jazzy','Sleepy','Brave','Bouncy','Tiny','Swift','Cozy','Sunny','Happy','Zippy'];
const NOUN = ['Acorn','Reed','Whisker','Tail','Pinecone','Hazelnut','Maple','Chestnut','Melody','Note','Twig','Bell'];
const FURS = new Set(['classic','grey','red','golden','cocoa','snow','mint','rose','lavender','midnight']);
const ITEMS = new Set(['bowtie','beret','medal','crown']);
const CHEERS = new Set(['👏','🔥','🎵','💪','⭐']);
const safeName = (id) => {
  const n = [...id].reduce((s,c) => (s * 31 + c.charCodeAt(0)) >>> 0, 0);
  return `${ADJ[n % ADJ.length]} ${NOUN[Math.floor(n / ADJ.length) % NOUN.length]}`;
};

export function attachPresence(server, db, config) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
  const players = new Map();
  const blocked = (a,b) => !!db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').get(a,b,b,a);
  const broadcast = () => {
    for (const [ws, me] of players) {
      if (ws.readyState !== 1) continue;
      ws.send(JSON.stringify({ type: 'room', players: [...players.values()].filter(p => !blocked(me.id,p.id)).map(({ lastCheer, ...p }) => p) }));
    }
  };
  server.on('upgrade', (req, socket, head) => {
    if (config.serviceMode === 'setup') { socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n'); return; }
    if (req.url !== '/api/room' || (req.headers.origin && !config.allowedOrigins.includes(req.headers.origin)) || wss.clients.size >= 200) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
    }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws));
  });
  wss.on('connection', ws => {
    let session = null;
    let count = 0;
    let window = Date.now();
    const deadline = setTimeout(() => ws.close(1008, 'Authenticate first'), 5000);
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', () => {});
    ws.on('message', raw => {
      try {
        if (Date.now() - window > 1000) { count = 0; window = Date.now(); }
        if (++count > 15) return ws.close(1008, 'Too many messages');
        const m = JSON.parse(String(raw));
        if (m.type === 'auth') {
          if (session) return;
          session = sessionFor(db, m.token);
          if (!session || session.banned || session.identity_banned) return ws.close(1008, 'Session expired or restricted');
          clearTimeout(deadline);
          ws.sessionHash = session.hash;
          // A single presence identity per account; client ids and names are never trusted.
          for (const [other,p] of players) if (p.id === session.profile_id) other.close(1000, 'Connected elsewhere');
          players.set(ws, { id: session.profile_id, name: safeName(session.profile_id), fur: 'classic', items: [], state: 'lobby', piece: null, since: Date.now(), lastCheer: 0 });
          ws.send(JSON.stringify({ type: 'identity', id: session.profile_id, name: safeName(session.profile_id) }));
          broadcast(); return;
        }
        if (!session || !db.prepare('SELECT 1 FROM sessions WHERE hash=? AND expires_at>?').get(session.hash,Date.now())) return ws.close(1008,'Session expired');
        const me = players.get(ws);
        if (!me) return;
        if (m.type === 'hello') {
          me.fur = FURS.has(m.fur) ? m.fur : 'classic';
          me.items = Array.isArray(m.items) ? m.items.filter(i => ITEMS.has(i)).slice(0,4) : [];
          broadcast();
        } else if (m.type === 'status') {
          const state = m.state === 'practicing' ? 'practicing' : 'lobby';
          if (state !== me.state) me.since = Date.now();
          me.state = state;
          // Do not publish user-supplied score titles or any arbitrary text.
          me.piece = state === 'practicing' ? 'Practicing' : null;
          broadcast();
        } else if (m.type === 'cheer' && CHEERS.has(m.emoji) && Date.now()-me.lastCheer >= 1000) {
          me.lastCheer = Date.now();
          for (const [other,p] of players) if (p.id === m.to && p.id !== me.id && !blocked(me.id,p.id)) {
            other.send(JSON.stringify({ type: 'cheer', from: me.id, fromName: me.name, emoji: m.emoji }));
          }
        }
      } catch { ws.close(1008, 'Invalid message'); }
    });
    ws.on('close', () => { clearTimeout(deadline); if (players.delete(ws)) broadcast(); });
  });
  const timer = setInterval(() => {
    for (const ws of wss.clients) {
      const p = players.get(ws);
      if (!ws.isAlive || (p && !db.prepare('SELECT 1 FROM sessions WHERE hash=? AND expires_at>?').get(ws.sessionHash, Date.now()))) { ws.terminate(); continue; }
      ws.isAlive = false; ws.ping();
    }
  }, 15000);
  timer.unref();
  return {
    broadcast,
    disconnect(id) { for (const [ws,p] of players) if (p.id === id) ws.close(1000, 'Session ended'); },
    close() { clearInterval(timer); for (const ws of wss.clients) ws.terminate(); wss.close(); },
  };
}
