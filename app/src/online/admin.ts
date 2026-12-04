import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ApiError, request } from './client';

/**
 * The teacher's admin sign-in. The ID and password are checked by the
 * server (ADMIN_USER / ADMIN_PASSWORD there), never stored in the app; the
 * app keeps only the 12-hour token the server hands back.
 */
const KEY = 'claribuddy.admin.v1';
interface Saved { token: string; expiresAt: number }
let current: Saved | null | undefined;

async function read(): Promise<Saved | null> {
  if (current !== undefined) return current;
  let raw: string | null = null;
  try {
    raw = Platform.OS === 'web' ? globalThis.sessionStorage?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY);
  } catch {
    raw = null;
  }
  try {
    current = raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    current = null;
  }
  if (current && current.expiresAt <= Date.now()) await write(null);
  return current ?? null;
}

async function write(next: Saved | null) {
  current = next;
  try {
    if (Platform.OS === 'web') {
      if (next) globalThis.sessionStorage?.setItem(KEY, JSON.stringify(next));
      else globalThis.sessionStorage?.removeItem(KEY);
    } else if (next) await SecureStore.setItemAsync(KEY, JSON.stringify(next), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Kept in memory for this run anyway.
  }
}

export const adminSignedIn = async () => Boolean(await read());

export async function adminLogin(username: string, password: string) {
  const r = await request<Saved>('/api/admin/login', { method: 'POST', token: null, body: { username, password } });
  await write(r);
}

export async function adminLogout() {
  const saved = await read();
  await write(null);
  if (saved) await request('/api/admin/logout', { method: 'POST', token: saved.token }).catch(() => undefined);
}

/** An admin API call. A 401 means the sign-in ran out: it is dropped, and the screen asks again. */
async function admin<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const saved = await read();
  if (!saved) throw new ApiError(401, '다시 로그인해 주세요.');
  try {
    return await request<T>(path, { ...options, token: saved.token });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) await write(null);
    throw e;
  }
}

export type AdminStatus = 'requested' | 'confirmed' | 'rejected' | 'completed' | 'cancelled';
export interface AdminBooking {
  id: string;
  startsAt: number;
  minutes: number;
  focus: string;
  format: string;
  school: string | null;
  note: string;
  contact: string;
  status: AdminStatus;
  amount: number;
  createdAt: number;
  account: string | null;
}
export interface AdminBlock { id: string; startsAt: number; endsAt: number; note: string }
export interface AdminStats {
  installs: { total: number; ios: number; android: number; today: number; last7Days: number };
  accounts: number;
  bookings: number;
}

export const getBookings = () => admin<{ bookings: AdminBooking[] }>('/api/admin/bookings').then((r) => r.bookings);
export const getStats = () => admin<AdminStats>('/api/admin/stats');
export const getBlocks = () => admin<{ blocks: AdminBlock[] }>('/api/admin/blocks').then((r) => r.blocks);
export const setStatus = (id: string, status: Exclude<AdminStatus, 'cancelled'>) =>
  admin(`/api/admin/bookings/${id}`, { method: 'POST', body: { status } });
export const addBlock = (startsAt: number, endsAt: number, note: string) =>
  admin<{ overlapping: number }>('/api/admin/blocks', { method: 'POST', body: { startsAt, endsAt, note } });
export const removeBlock = (id: string) => admin(`/api/admin/blocks/${id}`, { method: 'DELETE' });
