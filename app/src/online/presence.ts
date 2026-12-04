import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { API_URL, POLICY_VERSION, ensureSession, onSessionChange, request, serverConfigured } from './client';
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
 * Uses EXPO_PUBLIC_API_URL and an authenticated WebSocket on /api/room.
 * Joining is optional and requires an explicit privacy choice.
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
  enabled: boolean;
  players: Player[];
  me: Profile | null;
  cheers: Cheer[];
}

const PROFILE_KEY = 'claribuddy:profile:v1';

const ADJ = ['Nutty', 'Fluffy', 'Jazzy', 'Sleepy', 'Brave', 'Bouncy', 'Tiny', 'Swift', 'Cozy', 'Sunny', 'Happy', 'Zippy'];
const NOUN = ['Acorn', 'Reed', 'Whisker', 'Tail', 'Pinecone', 'Hazelnut', 'Maple', 'Chestnut', 'Melody', 'Note', 'Twig', 'Bell'];
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
export const randomName = () => `${pick(ADJ)} ${pick(NOUN)}`;

const ROOM_KEY = 'claribuddy:room-consent';

let snap: Snapshot = { enabled: false, connected: false, players: [], me: null, cheers: [] };
const listeners = new Set<(s: Snapshot) => void>();
const emit = (patch: Partial<Snapshot>) => {
  snap = { ...snap, ...patch };
  listeners.forEach((l) => l(snap));
};

let ws: WebSocket | null = null;
let started = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let connectionGeneration = 0;
let foreground = AppState.currentState !== 'background';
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
  send({ type: 'status', state: status.state, piece: null });
}

async function connect() {
  if (!snap.enabled || !serverConfigured || !foreground) return;
  const generation = ++connectionGeneration;
  try {
    const session = await ensureSession();
    if (generation !== connectionGeneration || !snap.enabled || !foreground) return;
    const socket = new WebSocket(API_URL.replace(/^http/, 'ws') + '/api/room');
    ws = socket;
    socket.onopen = () => {
      if (generation !== connectionGeneration) return socket.close();
      socket.send(JSON.stringify({ type: 'auth', token: session.token }));
    };
    socket.onmessage = (e) => {
      if (generation !== connectionGeneration) return;
      try {
        const m = JSON.parse(String(e.data));
        if (m.type === 'identity') {
          retry = 0;
          emit({ connected: true, me: { id:m.id, name:m.name, fur:snap.me?.fur ?? 'classic' } });
          void hello();
        } else if (m.type === 'room') emit({ players: m.players as Player[] });
        else if (m.type === 'cheer') {
          const c: Cheer = { key: ++cheerSeq, fromName: m.fromName, emoji: m.emoji };
          emit({ cheers: [...snap.cheers.slice(-4), c] });
          setTimeout(() => emit({ cheers: snap.cheers.filter(x => x.key !== c.key) }), 3500);
        }
      } catch {}
    };
    socket.onclose = () => {
      if (generation !== connectionGeneration) return;
      emit({ connected:false, players:[] });scheduleRetry();
    };
    socket.onerror = () => socket.close();
  } catch { scheduleRetry(); }
}
function scheduleRetry() {
  if (!snap.enabled || !foreground || retryTimer) return;
  retry=Math.min(retry+1,6);
  retryTimer=setTimeout(()=>{retryTimer=null;void connect();},1000*2**retry);
}
function disconnect() {
  connectionGeneration++;
  if(retryTimer)clearTimeout(retryTimer);retryTimer=null;
  ws?.close();ws=null;emit({connected:false,players:[],cheers:[]});
}
export async function setRoomEnabled(enabled:boolean) {
  await AsyncStorage.setItem(ROOM_KEY,enabled?POLICY_VERSION:'');
  if(enabled&&!snap.me)emit({me:await loadProfile()});
  disconnect();emit({enabled});if(enabled)await connect();
}
export async function forgetPresence() {
  disconnect();emit({enabled:false,me:null});
  await AsyncStorage.removeItem(ROOM_KEY);await AsyncStorage.removeItem(PROFILE_KEY);
}
export async function startPresence() {
  if(started)return;started=true;
  emit({ me:await loadProfile(),enabled:(await AsyncStorage.getItem(ROOM_KEY))===POLICY_VERSION });
  onSessionChange(()=>{disconnect();void connect();});
  AppState.addEventListener('change',state=>{foreground=state==='active';disconnect();if(foreground)void connect();});
  if(snap.enabled)await connect();
}
export async function blockPlayer(target:string,remove=false) {
  await request('/api/room/block',{method:'POST',body:{target,remove}});
}
export async function reportPlayer(target:string,reason:'harassment'|'spam'|'other') {
  await request('/api/room/report',{method:'POST',body:{target,reason}});
}

/** Tell the room what you are doing. */
export function setPresenceStatus(state: 'lobby' | 'practicing', piece: string | null = null) {
  status = { state, piece };
  send({ type: 'status', state: status.state, piece: null });
}

export function sendCheer(to: string, emoji: CheerEmoji) {
  send({ type: 'cheer', to, emoji });
}

/** Re-sends your profile, e.g. after a new outfit or a new name. */
export async function updateProfile(patch: Partial<Pick<Profile, 'fur'>>) {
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
