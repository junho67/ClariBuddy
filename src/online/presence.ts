import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type HazelFur, type HazelItem } from '../components/hazel/hazelSvg';
import { outfitFor, unitsCompleted } from '../components/hazel/outfit';
import { loadLocalState } from '../storage/localStore';

/**
 * Live practice-room presence: who else is here, and what they are playing.
 *
 * One WebSocket for the whole app, reconnecting with backoff. Screens read it
 * through usePresence(); the practice screen flips the status to "practicing"
 * while it is open. Works offline too — the room just shows you alone.
 *
 * Server: server/presence-server.mjs. Set EXPO_PUBLIC_PRESENCE_URL to point a
 * device at it (e.g. ws://192.168.0.10:8787); on web it defaults to the page's
 * own host, port 8787.
 */

export interface Player {
  id: string;
  name: string;
  fur: HazelFur;
  items: HazelItem[];
  state: 'lobby' | 'practicing';
  piece: string | null;
  since: number;
}

export interface Profile {
  id: string;
  name: string;
  fur: HazelFur;
}

export const CHEER_EMOJI = ['👏', '🔥', '🎵', '💪', '⭐'] as const;
export type CheerEmoji = (typeof CHEER_EMOJI)[number];

export interface Cheer {
  key: number;
  fromName: string;
  emoji: string;
}

interface Snapshot {
  connected: boolean;
  players: Player[];
  me: Profile | null;
  cheers: Cheer[];
}

const PROFILE_KEY = 'claribuddy:profile:v1';

const ADJ = ['Nutty', 'Fluffy', 'Jazzy', 'Sleepy', 'Brave', 'Bouncy', 'Tiny', 'Swift', 'Cozy', 'Sunny', 'Happy', 'Zippy'];
const NOUN = ['Acorn', 'Reed', 'Whisker', 'Tail', 'Pinecone', 'Hazelnut', 'Maple', 'Chestnut', 'Melody', 'Note', 'Twig', 'Bell'];
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
export const randomName = () => `${pick(ADJ)} ${pick(NOUN)}`;

function url(): string {
  const env = process.env.EXPO_PUBLIC_PRESENCE_URL;
  if (env) return env;
  if (Platform.OS === 'web' && typeof location !== 'undefined') return `ws://${location.hostname}:8787`;
  return 'ws://localhost:8787';
}

let snap: Snapshot = { connected: false, players: [], me: null, cheers: [] };
const listeners = new Set<(s: Snapshot) => void>();
const emit = (patch: Partial<Snapshot>) => {
  snap = { ...snap, ...patch };
  listeners.forEach((l) => l(snap));
};

let ws: WebSocket | null = null;
let started = false;
let retry = 0;
let status: { state: 'lobby' | 'practicing'; piece: string | null } = { state: 'lobby', piece: null };
let cheerSeq = 0;

async function loadProfile(): Promise<Profile> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    if (raw) return JSON.parse(raw) as Profile;
  } catch {}
  // The coat comes from the closet (local state), not from here; see hello().
  const p: Profile = { id: Math.random().toString(36).slice(2, 12), name: randomName(), fur: 'classic' };
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  return p;
}

const send = (m: object) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
};

async function hello() {
  let me = snap.me;
  if (!me) return;
  const state = await loadLocalState();
  // Furs are bought in the shop now; the room shows the one being worn.
  if (me.fur !== state.fur) {
    me = { ...me, fur: state.fur };
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(me));
    emit({ me });
  }
  const items = outfitFor(unitsCompleted(state));
  send({ type: 'hello', id: me.id, name: me.name, fur: me.fur, items });
  send({ type: 'status', ...status });
}

function connect() {
  try {
    ws = new WebSocket(url());
  } catch {
    scheduleRetry();
    return;
  }
  ws.onopen = () => {
    retry = 0;
    emit({ connected: true });
    void hello();
  };
  ws.onmessage = (e) => {
    try {
      const m = JSON.parse(String(e.data));
      if (m.type === 'room') emit({ players: m.players as Player[] });
      else if (m.type === 'cheer') {
        const c: Cheer = { key: ++cheerSeq, fromName: m.fromName, emoji: m.emoji };
        emit({ cheers: [...snap.cheers.slice(-4), c] });
        setTimeout(() => emit({ cheers: snap.cheers.filter((x) => x.key !== c.key) }), 3500);
      }
    } catch {}
  };
  ws.onclose = () => {
    emit({ connected: false, players: [] });
    scheduleRetry();
  };
  ws.onerror = () => ws?.close();
}

function scheduleRetry() {
  retry = Math.min(retry + 1, 6);
  setTimeout(connect, 1000 * 2 ** retry);
}

/** Opens the connection once, at app start. */
export async function startPresence() {
  if (started) return;
  started = true;
  emit({ me: await loadProfile() });
  connect();
}

/** Tell the room what you are doing. */
export function setPresenceStatus(state: 'lobby' | 'practicing', piece: string | null = null) {
  status = { state, piece };
  send({ type: 'status', ...status });
}

export function sendCheer(to: string, emoji: CheerEmoji) {
  send({ type: 'cheer', to, emoji });
}

/** Re-sends your profile, e.g. after a new outfit or a new name. */
export async function updateProfile(patch: Partial<Omit<Profile, 'id'>>) {
  if (!snap.me) return;
  const me = { ...snap.me, ...patch };
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(me));
  emit({ me });
  void hello();
}

export function usePresence(): Snapshot {
  const [s, set] = useState(snap);
  useEffect(() => {
    listeners.add(set);
    set(snap);
    return () => {
      listeners.delete(set);
    };
  }, []);
  return s;
}
