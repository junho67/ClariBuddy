import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * School verification by email.
 *
 * A partner school is an email domain (chadwickinternational.org) and the
 * school's name. A learner types their school address, we email it a
 * six-digit code, and the right code earns a school pass: Plus and 1:1
 * lessons free.
 *
 * The pass is a signed token the app keeps, not a row tied to a session, so
 * it survives guest sessions being renewed. It names the school, the domain
 * and when it runs out (a year). A pass for a domain the teacher has since
 * removed stops counting.
 *
 * The address itself is never stored. We keep a keyed fingerprint of it
 * (HMAC with a server secret) to cap how many devices one address can open,
 * and to count verified learners per school for the admin screen.
 *
 *   GET    /api/school/partners    the partner schools and their domains
 *   POST   /api/school/email       { email, lang } → emails a code
 *   POST   /api/school/verify      { code } → { pass, school, expiresAt }
 *   POST   /api/school/check       { pass } → whether it still counts
 *   GET    /api/admin/schools      partner schools with verified counts
 *   POST   /api/admin/schools      { domain, school }
 *   DELETE /api/admin/schools/:domain
 */

const CODE_MS = 10 * 60000;
const PASS_MS = 365 * 86400000;
const MAX_TRIES = 5;
/** Devices one school address may open within a year. */
const MAX_DEVICES = 5;

/** Partner schools that exist from the start. More are added on the admin screen. */
const SEED = [['chadwickinternational.org', 'Chadwick International']];

const clean = (text, max) => String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
export const validDomain = (d) => typeof d === 'string' && d.length <= 120 && /^(?=.{3,120}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d);
const validEmail = (e) => typeof e === 'string' && e.length <= 254 && /^[^\s@<>,;"]{1,64}@[^\s@<>,;"]+$/.test(e);

export function ensureSchoolTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS school_domains (domain TEXT PRIMARY KEY, school TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS school_codes (
      owner TEXT PRIMARY KEY, email_hash TEXT NOT NULL, domain TEXT NOT NULL, code_hash TEXT NOT NULL,
      tries INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS school_passes (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, email_hash TEXT NOT NULL, domain TEXT NOT NULL,
      school TEXT NOT NULL, verified_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS school_passes_email ON school_passes(email_hash);
    CREATE INDEX IF NOT EXISTS school_passes_owner ON school_passes(owner);
    CREATE TABLE IF NOT EXISTS server_secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  const now = Date.now();
  for (const [domain, school] of SEED) db.prepare('INSERT OR IGNORE INTO school_domains(domain,school,created_at) VALUES (?,?,?)').run(domain, school, now);
}

/** A random key made once and kept in the database: signs passes and keys the address fingerprints. */
function secret(db) {
  const row = db.prepare("SELECT value FROM server_secrets WHERE name='school'").get();
  if (row) return Buffer.from(row.value, 'base64');
  const value = randomBytes(32);
  db.prepare("INSERT OR IGNORE INTO server_secrets(name,value) VALUES ('school',?)").run(value.toString('base64'));
  return Buffer.from(db.prepare("SELECT value FROM server_secrets WHERE name='school'").get().value, 'base64');
}

const mac = (db, text) => createHmac('sha256', secret(db)).update(text).digest('base64url');
const equal = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

/** The partner school an address belongs to: its own domain or a subdomain of it (students.school.org). */
export function partnerFor(db, domain) {
  const parts = domain.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const row = db.prepare('SELECT domain,school FROM school_domains WHERE domain=?').get(parts.slice(i).join('.'));
    if (row) return row;
  }
  return null;
}

/** Signs a pass. */
function issuePass(db, body) {
  const payload = Buffer.from(JSON.stringify(body)).toString('base64url');
  return `${payload}.${mac(db, `pass:${payload}`)}`;
}

/**
 * The school a pass is good for right now, or null: a bad signature, an
 * expired pass and a school no longer on the list all count as no pass.
 */
export function readPass(db, token) {
  if (typeof token !== 'string' || token.length > 1024) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !equal(sig, mac(db, `pass:${payload}`))) return null;
  let body;
  try {
    body = JSON.parse(Buffer.from(payload, 'base64url').toString());
  } catch {
    return null;
  }
  if (!body || typeof body.d !== 'string' || !(body.x > Date.now())) return null;
  const partner = db.prepare('SELECT school FROM school_domains WHERE domain=?').get(body.d);
  if (!partner) return null;
  return { school: partner.school, domain: body.d, expiresAt: body.x, id: body.i };
}

/** Removes everything school-related about an identity (account or guest deletion). */
export function eraseSchool(db, owner) {
  db.prepare('DELETE FROM school_codes WHERE owner=?').run(owner);
  db.prepare('DELETE FROM school_passes WHERE owner=?').run(owner);
}

function mailReady(config) {
  if (!config.resendKey || !config.mailFrom) return false;
  // Resend's shared test sender only delivers to the Resend account's owner.
  return !(config.production && /@resend\.dev>?$/i.test(config.mailFrom.trim()));
}

const MAIL = {
  en: (code, school) => ({
    subject: `Your ClariBuddy school code: ${code}`,
    lines: [`Your code to confirm you are at ${school}:`, code, 'It works for 10 minutes. If you did not ask for it, you can ignore this email.'],
  }),
  ko: (code, school) => ({
    subject: `ClariBuddy 학교 인증 코드: ${code}`,
    lines: [`${school} 학생인지 확인하는 코드예요:`, code, '10분 동안 쓸 수 있어요. 직접 요청하지 않았다면 이 메일은 무시해도 돼요.'],
  }),
};

async function sendCode(config, to, code, school, lang) {
  const { subject, lines } = (MAIL[lang] ?? MAIL.en)(code, school);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const html = `<div style="font:16px/1.6 -apple-system,system-ui,sans-serif;color:#18181b;max-width:480px">
<p style="margin:0 0 12px">${esc(lines[0])}</p>
<p style="margin:0 0 16px;font-size:34px;font-weight:800;letter-spacing:8px">${esc(lines[1])}</p>
<p style="margin:0;color:#71717a;font-size:14px">${esc(lines[2])}</p>
</div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: config.mailFrom, to: [to], subject, html, text: lines.join('\n\n') }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 300)}`);
}

/** Learner endpoints. GET /api/school/partners needs no session; the rest do. */
export async function handleSchool({ req, res, pathname, session, db, config, bodyOf, json, fail, rate, ip }) {
  if (!pathname.startsWith('/api/school/')) return false;
  if (req.method === 'GET' && pathname === '/api/school/partners') {
    const rows = db.prepare('SELECT domain,school FROM school_domains ORDER BY school,domain').all();
    const bySchool = new Map();
    for (const r of rows) bySchool.set(r.school, [...(bySchool.get(r.school) ?? []), r.domain]);
    json(res, 200, { schools: [...bySchool].map(([school, domains]) => ({ school, domains })), emailReady: mailReady(config) || !config.production });
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/school/check') {
    const b = await bodyOf(req, 2048);
    const pass = readPass(db, b.pass);
    json(res, 200, pass ? { valid: true, school: pass.school, domain: pass.domain, expiresAt: pass.expiresAt } : { valid: false });
    return true;
  }
  if (!session) fail(401, 'Please reconnect or log in again.');
  if (session.banned || session.identity_banned) fail(403, 'This identity is restricted.');
  const owner = session.profile_id;

  if (req.method === 'POST' && pathname === '/api/school/email') {
    const b = await bodyOf(req, 2048);
    const email = clean(b.email, 254).toLowerCase();
    if (!validEmail(email)) fail(400, 'Enter your school email address.');
    const partner = partnerFor(db, email.split('@')[1]);
    if (!partner) fail(422, 'That email is not from a school on ClariBuddy yet.');
    if (!mailReady(config) && config.production) fail(503, 'School email checks are not switched on yet. Please try again later.');
    rate(`school-email:${owner}`, 5, 3600000);
    rate(`school-email-ip:${ip}`, 20, 3600000);
    const emailHash = mac(db, `email:${email}`);
    rate(`school-email-addr:${emailHash}`, 5, 86400000);
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    db.prepare(`INSERT INTO school_codes(owner,email_hash,domain,code_hash,tries,expires_at) VALUES (?,?,?,?,0,?)
      ON CONFLICT(owner) DO UPDATE SET email_hash=excluded.email_hash,domain=excluded.domain,code_hash=excluded.code_hash,tries=0,expires_at=excluded.expires_at`)
      .run(owner, emailHash, partner.domain, mac(db, `code:${owner}:${code}`), Date.now() + CODE_MS);
    if (!mailReady(config)) {
      // Development without a mail key: the code goes to the server log instead.
      console.log(`[dev] School code for ${partner.school}: ${code}`);
    } else {
      try {
        await sendCode(config, email, code, partner.school, b.lang === 'ko' ? 'ko' : 'en');
      } catch (e) {
        db.prepare('DELETE FROM school_codes WHERE owner=?').run(owner);
        console.error(`School code email failed: ${e?.message ?? e}`);
        fail(502, 'We could not send the email. Check the address and try again.');
      }
    }
    json(res, 200, { sent: true, school: partner.school });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/school/verify') {
    const b = await bodyOf(req, 1024);
    const code = String(b.code ?? '').replace(/\D/g, '');
    const row = db.prepare('SELECT * FROM school_codes WHERE owner=?').get(owner);
    if (!row || row.expires_at < Date.now()) {
      if (row) db.prepare('DELETE FROM school_codes WHERE owner=?').run(owner);
      fail(410, 'That code has expired. Send a new one.');
    }
    if (row.tries >= MAX_TRIES) {
      db.prepare('DELETE FROM school_codes WHERE owner=?').run(owner);
      fail(429, 'Too many tries. Send a new code.');
    }
    if (code.length !== 6 || !equal(mac(db, `code:${owner}:${code}`), row.code_hash)) {
      db.prepare('UPDATE school_codes SET tries=tries+1 WHERE owner=?').run(owner);
      fail(400, 'That code is not right. Check the email and try again.');
    }
    const partner = db.prepare('SELECT domain,school FROM school_domains WHERE domain=?').get(row.domain);
    if (!partner) fail(422, 'That email is not from a school on ClariBuddy yet.');
    const now = Date.now();
    // One address opens a few devices, not a whole class's worth.
    const devices = db.prepare('SELECT COUNT(*) AS n FROM school_passes WHERE email_hash=? AND owner<>? AND expires_at>?').get(row.email_hash, owner, now).n;
    if (devices >= MAX_DEVICES) fail(409, 'This school email is already used on too many devices. Ask your teacher for help.');
    const id = randomBytes(9).toString('base64url');
    const expiresAt = now + PASS_MS;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM school_passes WHERE owner=?').run(owner);
      db.prepare('INSERT INTO school_passes(id,owner,email_hash,domain,school,verified_at,expires_at) VALUES (?,?,?,?,?,?,?)').run(id, owner, row.email_hash, partner.domain, partner.school, now, expiresAt);
      db.prepare('DELETE FROM school_codes WHERE owner=?').run(owner);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    const pass = issuePass(db, { i: id, d: partner.domain, x: expiresAt });
    json(res, 200, { pass, school: partner.school, domain: partner.domain, verifiedAt: now, expiresAt });
    return true;
  }
  fail(404, 'Not found.');
}

/** Admin endpoints, called from handleAdmin once the caller is known to be the teacher. */
export async function handleAdminSchools({ req, res, pathname, db, bodyOf, json, fail }) {
  if (!pathname.startsWith('/api/admin/schools')) return false;
  const log = (action, detail) =>
    db.prepare('INSERT INTO admin_log(id,at,action,target,target_name,detail) VALUES (?,?,?,?,?,?)').run(randomBytes(12).toString('hex'), Date.now(), action, null, null, detail);
  if (req.method === 'GET' && pathname === '/api/admin/schools') {
    const schools = db
      .prepare(`SELECT d.domain,d.school,d.created_at AS createdAt,
          (SELECT COUNT(DISTINCT p.email_hash) FROM school_passes p WHERE p.domain=d.domain AND p.expires_at>?) AS verified
        FROM school_domains d ORDER BY d.school,d.domain`)
      .all(Date.now());
    json(res, 200, { schools });
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/admin/schools') {
    const b = await bodyOf(req, 2048);
    const domain = clean(b.domain, 120).toLowerCase().replace(/^@/, '');
    const school = clean(b.school, 80);
    if (!validDomain(domain)) fail(400, 'Enter the part after @, like school.org.');
    if (school.length < 2) fail(400, 'Enter the school’s name.');
    db.prepare('INSERT INTO school_domains(domain,school,created_at) VALUES (?,?,?) ON CONFLICT(domain) DO UPDATE SET school=excluded.school').run(domain, school, Date.now());
    log('school-add', `${school} @${domain}`);
    json(res, 201, { domain, school });
    return true;
  }
  const m = /^\/api\/admin\/schools\/([a-z0-9.-]{3,120})$/.exec(pathname);
  if (req.method === 'DELETE' && m) {
    const row = db.prepare('SELECT school FROM school_domains WHERE domain=?').get(m[1]);
    if (!row) fail(404, 'School not found.');
    // Passes for the domain stop counting at once (readPass looks the domain up).
    db.prepare('DELETE FROM school_domains WHERE domain=?').run(m[1]);
    db.prepare('DELETE FROM school_codes WHERE domain=?').run(m[1]);
    log('school-remove', `${row.school} @${m[1]}`);
    json(res, 200, { domain: m[1], deleted: true });
    return true;
  }
  fail(404, 'Not found.');
}
