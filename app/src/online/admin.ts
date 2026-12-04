import { ApiError, request } from './client';

/**
 * The lesson admin API. Allowed only for the teacher's admin account, which
 * logs in on the normal log-in screen; its password is set on the server
 * (ADMIN_USER / ADMIN_PASSWORD) and never kept in the app.
 */
async function admin<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  try {
    return await request<T>(path, options);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) throw new ApiError(401, 'admin 계정으로 로그인해야 볼 수 있어요.');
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
