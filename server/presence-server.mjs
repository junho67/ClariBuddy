/**
 * ClariBuddy practice-room presence server.
 *
 * Tracks who is in the room right now and what they are doing, and relays
 * cheers between them. Nothing is stored: when the process restarts the room
 * is empty, and a player disappears the moment their connection drops.
 *
 * Deliberately no chat — only a fixed set of cheer emoji — so there is nothing
 * to moderate.
 *
 * Protocol (JSON over WebSocket):
 *   client → server
 *     { type: 'hello', id, name, fur, items }          join / update profile
 *     { type: 'status', state: 'lobby'|'practicing', piece? }
 *     { type: 'cheer', to, emoji }
 *   server → client
 *     { type: 'room', players: [{ id, name, fur, items, state, piece, since }] }
 *     { type: 'cheer', from, fromName, emoji }
 *
 * Run: npm run presence        (PORT=8787 by default)
 */
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT ?? 8787);
const MAX_PLAYERS = 200;
const CHEERS = new Set(['👏', '🔥', '🎵', '💪', '⭐']);
const FURS = new Set(['classic', 'grey', 'red', 'golden', 'cocoa', 'snow', 'mint', 'rose', 'lavender', 'midnight']);
const ITEMS = new Set(['bowtie', 'beret', 'medal', 'crown']);

/** @type {Map<import('ws').WebSocket, {id:string,name:string,fur:string,items:string[],state:string,piece:string|null,since:number,lastCheer:number}>} */
const players = new Map();

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, max);

function snapshot() {
  return JSON.stringify({
    type: 'room',
    players: [...players.values()].map(({ id, name, fur, items, state, piece, since }) => ({
      id,
      name,
      fur,
      items,
      state,
      piece,
      since,
    })),
  });
}

function broadcast() {
  const msg = snapshot();
  for (const ws of players.keys()) if (ws.readyState === ws.OPEN) ws.send(msg);
}

const wss = new WebSocketServer({ port: PORT, maxPayload: 2048 });

wss.on('connection', (ws) => {
  if (players.size >= MAX_PLAYERS) {
    ws.close(1013, 'room full');
    return;
  }
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', (raw) => {
    let m;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    const me = players.get(ws);

    if (m.type === 'hello') {
      const id = clean(m.id, 40);
      if (!id) return;
      players.set(ws, {
        id,
        name: clean(m.name, 24) || 'Squirrel',
        fur: FURS.has(m.fur) ? m.fur : 'classic',
        items: Array.isArray(m.items) ? m.items.filter((i) => ITEMS.has(i)).slice(0, 4) : [],
        state: me?.state ?? 'lobby',
        piece: me?.piece ?? null,
        since: me?.since ?? Date.now(),
        lastCheer: 0,
      });
      broadcast();
      return;
    }
    if (!me) return;

    if (m.type === 'status') {
      const state = m.state === 'practicing' ? 'practicing' : 'lobby';
      if (state !== me.state) me.since = Date.now();
      me.state = state;
      me.piece = state === 'practicing' ? clean(m.piece, 40) || null : null;
      broadcast();
    } else if (m.type === 'cheer') {
      // One cheer a second per player, only known emoji, never to yourself.
      const now = Date.now();
      if (now - me.lastCheer < 1000 || !CHEERS.has(m.emoji) || m.to === me.id) return;
      me.lastCheer = now;
      for (const [other, p] of players) {
        if (p.id === m.to && other.readyState === other.OPEN) {
          other.send(JSON.stringify({ type: 'cheer', from: me.id, fromName: me.name, emoji: m.emoji }));
        }
      }
    }
  });

  ws.on('close', () => {
    if (players.delete(ws)) broadcast();
  });
});

// Drop connections that stopped answering (phone locked, network gone).
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 15000);

console.log(`practice-room presence on ws://localhost:${PORT}`);
