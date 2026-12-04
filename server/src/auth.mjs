import { randomBytes, randomUUID, createHash, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
export const digest = (s) => createHash('sha256').update(s).digest('hex');
export const token = () => randomBytes(32).toString('base64url');
export const usernameOf = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const validUsername = value => /^[a-z][a-z0-9_]{2,31}$/.test(value);
export const recoveryCode = () => `CBR1-${token()}`;
export const validRecovery = value => typeof value === 'string' && /^CBR1-[A-Za-z0-9_-]{43}$/.test(value.trim());
export const recoveryMatches = (raw,hash) => validRecovery(raw) && timingSafeEqual(Buffer.from(digest(raw.trim()),'hex'),Buffer.from(hash??digest('no-recovery-key'),'hex'));
export const validPassword = (value) => typeof value === 'string' && value.length >= 10 && Buffer.byteLength(value) <= 256;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

export async function checkPassword(password, stored) {
  // Bound input before scheduling expensive work in the libuv pool.
  if (typeof password !== 'string' || Buffer.byteLength(password) > 256) return false;
  const [salt, hex] = stored.split(':');
  const actual = await scrypt(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function newSession(db, user = null) {
  const raw = token();
  const expiresAt = Date.now() + (user ? 30 : 7) * 86400000;
  const profileId = user?.id ?? randomUUID();
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(digest(raw), user?.id ?? null, profileId, expiresAt);
  return { token: raw, expiresAt, kind: user?'account':'guest', username: user?.username ?? null, profileId, backupEnabled: !!user?.backup_enabled&&!user?.banned, restricted:!!user?.banned };
}

export function sessionFor(db, raw) {
  if (typeof raw !== 'string' || raw.length > 100) return null;
  return db.prepare(`SELECT s.*, u.username, u.backup_enabled, u.banned,
    EXISTS(SELECT 1 FROM identity_bans WHERE id=s.profile_id) AS identity_banned
    FROM sessions s LEFT JOIN users u ON s.user_id=u.id
    WHERE s.hash=? AND s.expires_at>? AND (s.user_id IS NULL OR u.verified=1)`).get(digest(raw), Date.now()) ?? null;
}
