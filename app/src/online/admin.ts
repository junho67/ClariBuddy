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
  openTickets: number;
  newReports: number;
  suspended: number;
}

export const getBookings = () => admin<{ bookings: AdminBooking[] }>('/api/admin/bookings').then((r) => r.bookings);
export const getStats = () => admin<AdminStats>('/api/admin/stats');
export const getBlocks = () => admin<{ blocks: AdminBlock[] }>('/api/admin/blocks').then((r) => r.blocks);
export const setStatus = (id: string, status: Exclude<AdminStatus, 'cancelled'>) =>
  admin(`/api/admin/bookings/${id}`, { method: 'POST', body: { status } });
export const addBlock = (startsAt: number, endsAt: number, note: string) =>
  admin<{ overlapping: number }>('/api/admin/blocks', { method: 'POST', body: { startsAt, endsAt, note } });
export const removeBlock = (id: string) => admin(`/api/admin/blocks/${id}`, { method: 'DELETE' });

/** A partner school: students with an address at `domain` can verify. `verified` counts addresses verified in the last year. */
export interface AdminSchool { domain: string; school: string; createdAt: number; verified: number }
export const getSchools = () => admin<{ schools: AdminSchool[] }>('/api/admin/schools').then((r) => r.schools);
export const addSchool = (school: string, domain: string) => admin('/api/admin/schools', { method: 'POST', body: { school, domain } });
export const removeSchool = (domain: string) => admin(`/api/admin/schools/${encodeURIComponent(domain)}`, { method: 'DELETE' });

// ---- Accounts, support, reports, log -------------------------------------------

export interface ProgressSummary { xp: number; streak: number; level: string | null; lastActiveDay: string | null; itemsPlayed: number; scores: number; updatedAt: number }
export interface AdminUserRow {
  id: string;
  username: string;
  createdAt: number;
  banned: boolean;
  backupEnabled: boolean;
  admin: boolean;
  lessons: number;
  openTickets: number;
  reports: number;
  sessionUntil: number | null;
  progress: ProgressSummary | null;
}
export interface AdminTicket {
  id: string;
  owner: string;
  category: string;
  message: string;
  response: string | null;
  status: string;
  createdAt: number;
  updatedAt: number;
  account: string | null;
}
export interface AdminUserDetail {
  user: { id: string; username: string; createdAt: number; banned: boolean; backupEnabled: boolean; admin: boolean; termsVersion: string | null };
  progress: ProgressSummary | null;
  bookings: { id: string; startsAt: number; minutes: number; status: AdminStatus; amount: number; contact: string; note: string; createdAt: number }[];
  tickets: Omit<AdminTicket, 'owner' | 'account'>[];
  reportsAgainst: { id: string; reason: string; reviewed: number; createdAt: number }[];
  reportsMade: number;
  sessions: number;
}
export interface AdminReport {
  id: string;
  owner: string;
  target: string;
  reason: string;
  reviewed: boolean;
  createdAt: number;
  ownerName: string | null;
  targetName: string | null;
  targetReports: number;
  targetSuspended: boolean;
}
export interface AdminLogEntry { id: string; at: number; action: string; target: string | null; targetName: string | null; detail: string }

export const getUsers = (q: string, offset = 0) =>
  admin<{ users: AdminUserRow[]; total: number }>(`/api/admin/users?q=${encodeURIComponent(q)}&offset=${offset}`);
export const getUser = (id: string) => admin<AdminUserDetail>(`/api/admin/users/${id}`);
export const resetPassword = (id: string) => admin<{ password: string }>(`/api/admin/users/${id}/password`, { method: 'POST' });
export const signOutEverywhere = (id: string) => admin<{ ended: number }>(`/api/admin/users/${id}/signout`, { method: 'POST' });
export const setSuspended = (id: string, suspended: boolean, reason = '') =>
  admin(`/api/admin/users/${id}/suspend`, { method: 'POST', body: { suspended, reason } });
export const deleteUser = (id: string, confirm: string) => admin(`/api/admin/users/${id}`, { method: 'DELETE', body: { confirm } });
export const getTickets = (all: boolean) => admin<{ tickets: AdminTicket[] }>(`/api/admin/tickets${all ? '?status=all' : ''}`).then((r) => r.tickets);
export const answerTicket = (id: string, response: string) => admin(`/api/admin/tickets/${id}`, { method: 'POST', body: { response } });
export const closeTicket = (id: string) => admin(`/api/admin/tickets/${id}`, { method: 'POST', body: { close: true } });
export const getReports = () => admin<{ reports: AdminReport[] }>('/api/admin/reports').then((r) => r.reports);
export const reviewReport = (id: string) => admin(`/api/admin/reports/${id}`, { method: 'POST' });
export const getLog = () => admin<{ entries: AdminLogEntry[] }>('/api/admin/log').then((r) => r.entries);
