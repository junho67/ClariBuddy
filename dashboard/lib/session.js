import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Login sessions for the dashboard.
 *
 * The login page posts the user name and password once; after that a signed,
 * HttpOnly cookie carries the session. The signing key is derived from the
 * password and admin token, so changing either one logs everyone out. No
 * session store is needed.
 */
const COOKIE = 'cb_session';
const DAYS = 7;
const sha = (text) => createHash('sha256').update(String(text)).digest();

function key() {
  const { DASHBOARD_USER: u, DASHBOARD_PASSWORD: p, ADMIN_TOKEN: t } = process.env;
  if (!u || !p || !t) return null;
  return sha(`session:${u}:${p}:${t}`);
}

const sign = (k, payload) => createHmac('sha256', k).update(payload).digest('base64url');

/** True when the user name and password match, in constant time. */
export function credentialsMatch(user, pass) {
  const { DASHBOARD_USER: u, DASHBOARD_PASSWORD: p } = process.env;
  if (!u || !p) return false;
  return timingSafeEqual(sha(`${user}\n${pass}`), sha(`${u}\n${p}`));
}

export function sessionCookie() {
  const k = key();
  const expires = Date.now() + DAYS * 86400000;
  const value = `${expires}.${sign(k, String(expires))}`;
  // Lax, not Strict: opening the dashboard from the email link is a
  // cross-site navigation, and Strict would ask for the password every time.
  // Changes are POSTs, which Lax never sends cross-site, and are origin-checked too.
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
}

export const clearedCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export function loggedIn(req) {
  const k = key();
  if (!k) return false;
  const raw = String(req.headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`));
  if (!raw) return false;
  const [expires, mac] = raw.slice(COOKIE.length + 1).split('.');
  if (!expires || !mac || !(Number(expires) > Date.now())) return false;
  const want = Buffer.from(sign(k, expires));
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Requests that change something must come from this site's own pages. */
export function sameOrigin(req) {
  const origin = req.headers.origin;
  try {
    return !!origin && new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}
