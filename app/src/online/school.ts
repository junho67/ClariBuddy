import { clearSchoolPass, loadBilling, setSchoolPass } from '../billing/billing';
import { currentLanguage } from '../i18n';
import { ApiError, ensureSession, request, serverConfigured } from './client';

/**
 * School verification by email (server: schools.mjs).
 *
 * The learner types their school address, the server emails it a six-digit
 * code, and the right code comes back as a signed school pass. The pass
 * lives in billing state and makes Plus and 1:1 lessons free. The address
 * is sent once, to have the email sent, and is not kept on the phone or the
 * server.
 */
export interface Partner {
  school: string;
  domains: string[];
}

let partners: Partner[] | null = null;

/** Partner schools and their email domains. Cached for the session; null when offline. */
export async function loadPartners(): Promise<Partner[] | null> {
  if (partners) return partners;
  if (!serverConfigured) return null;
  try {
    const r = await request<{ schools: Partner[] }>('/api/school/partners', { token: null });
    partners = r.schools;
    return partners;
  } catch {
    return null;
  }
}

/** The partner school that a school from the list (by name) is, if it is one. */
export const partnerNamed = (list: Partner[] | null, name: string) =>
  list?.find((p) => p.school.toLowerCase() === name.trim().toLowerCase()) ?? null;

/** Asks the server to email a code. Returns the school the address belongs to. */
export async function sendSchoolCode(email: string): Promise<string> {
  await ensureSession();
  const r = await request<{ school: string }>('/api/school/email', {
    method: 'POST',
    body: { email: email.trim(), lang: currentLanguage() === 'ko' ? 'ko' : 'en' },
    timeout: 20000,
  });
  return r.school;
}

/** Checks the code; on success the pass is saved and its school returned. */
export async function verifySchoolCode(code: string): Promise<string> {
  await ensureSession();
  const r = await request<{ pass: string; school: string; domain: string; verifiedAt: number; expiresAt: number }>('/api/school/verify', {
    method: 'POST',
    body: { code: code.replace(/\D/g, '') },
  });
  await setSchoolPass({ pass: r.pass, school: r.school, domain: r.domain, since: new Date(r.verifiedAt).toISOString(), expiresAt: r.expiresAt });
  return r.school;
}

/**
 * On launch: asks whether the saved pass still counts, and drops it if the
 * school has left or the pass has run out. Offline, the pass stays as it is.
 */
export async function refreshSchoolPass() {
  const state = await loadBilling();
  const saved = state.school;
  if (!saved || !serverConfigured) return;
  try {
    const r = await request<{ valid: boolean; school?: string; expiresAt?: number }>('/api/school/check', {
      method: 'POST',
      body: { pass: saved.pass },
      token: null,
    });
    if (!r.valid) await clearSchoolPass();
    else if (r.school && r.school !== saved.school) await setSchoolPass({ ...saved, school: r.school });
  } catch (e) {
    if (e instanceof ApiError && e.status === 0) return;
  }
}
