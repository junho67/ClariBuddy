import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const POLICY_VERSION = '2026-10-23-v2';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
export const serverConfigured = /^https:\/\//.test(API_URL) || (__DEV__ && /^http:\/\//.test(API_URL));
const SESSION_KEY = 'claribuddy.session.v2';
export interface Session { token:string; expiresAt:number; kind:'account'|'guest'; username:string|null; profileId:string; backupEnabled:boolean; restricted?:boolean; email?:string|null; admin?:boolean }
let current: Session | null = null;
let loading: Promise<Session | null> | null = null;
const listeners = new Set<() => void>();
export const onSessionChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const peekSession = () => current;

export async function loadSession() {
  if (!loading) loading = (async () => {
    let raw: string | null = null;
    try { raw = Platform.OS === 'web' ? globalThis.sessionStorage?.getItem(SESSION_KEY) ?? null : await SecureStore.getItemAsync(SESSION_KEY); }
    catch { /* A locked or unavailable keychain must not prevent guest practice. */ }
    try { current = raw ? JSON.parse(raw) as Session : null; } catch { current = null; }
    if (current && (!current.token || !current.profileId || current.expiresAt <= Date.now())) await saveSession(null);
    listeners.forEach(fn => fn());
    return current;
  })();
  await loading;
  return current;
}
export async function saveSession(next: Session | null) {
  if (Platform.OS === 'web') {
    if (next) globalThis.sessionStorage?.setItem(SESSION_KEY, JSON.stringify(next));
    else globalThis.sessionStorage?.removeItem(SESSION_KEY);
  } else if (next) await SecureStore.setItemAsync(SESSION_KEY,JSON.stringify(next),{keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});
  else await SecureStore.deleteItemAsync(SESSION_KEY);
  current = next;
  listeners.forEach(fn => fn());
}
export class ApiError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status=status; } }
export async function request<T>(path: string, options: {method?: string; body?: unknown; token?: string | null; timeout?: number} = {}): Promise<T> {
  if (!serverConfigured) throw new ApiError(503,'Online features are unavailable in this build. You can still practice on this device.');
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),options.timeout ?? 12000);
  try {
    const session = await loadSession();
    const auth = options.token === undefined ? session?.token : options.token;
    const res = await fetch(`${API_URL}${path}`,{
      method:options.method ?? 'GET',signal:controller.signal,
      headers:{...(options.body !== undefined ? {'Content-Type':'application/json'} : {}),...(auth ? {Authorization:`Bearer ${auth}`} : {})},
      ...(options.body !== undefined ? {body:JSON.stringify(options.body)} : {}),
    });
    const data = await res.json().catch(()=>null);
    if (!res.ok) throw new ApiError(res.status,data?.error ?? 'The request failed. Please try again.');
    return data as T;
  } catch(e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0,'Could not reach ClariBuddy. Check your connection and try again.');
  } finally { clearTimeout(timer); }
}
let guestPending: Promise<Session> | null = null;
export async function ensureSession(): Promise<Session> {
  const session = await loadSession();
  if (session && session.expiresAt > Date.now()) return session;
  if (!guestPending) guestPending = request<Session>('/api/auth/guest',{method:'POST',token:null}).then(async s=>{await saveSession(s);return s;}).finally(()=>{guestPending=null;});
  return guestPending;
}
