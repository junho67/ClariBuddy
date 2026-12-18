import { timingSafeEqual, createHash, randomBytes, randomUUID } from 'node:crypto';
import { checkPassword, digest, hashPassword, recoveryCode, sessionFor, validPassword, validUsername } from './auth.mjs';
import { POLICY_VERSION } from './legal.mjs';
import { installStats } from './installs.mjs';
import { attentionCounts, handleAdminUsers } from './adminUsers.mjs';
import { handleAdminSchools, readPass } from './schools.mjs';

/**
 * 1:1 lesson bookings.
 *
 * The app sends a booking request; the teacher is emailed, approves or
 * rejects it on the admin screen in the app (through /api/admin) or with
 * scripts/lessons.mjs, and the app reads the status back.
 *
 * Statuses: requested → confirmed → completed, or rejected by the teacher,
 * or cancelled by the learner. The app only knows requested, confirmed and
 * cancelled, so learners are shown rejected as cancelled and completed as
 * confirmed.
 *
 * Payment is a bank transfer straight to the teacher, outside the app (Apple
 * allows this for live one-to-one services, guideline 3.1.3(d)). The price is
 * fixed when the lesson is requested, and the teacher's account (config
 * lessonPay) is sent only with confirmed lessons that a verified school (see
 * schools.mjs) did not cover. Nothing here moves money or knows whether it was paid.
 */
const FOCUS = new Set(['tone', 'fingers', 'piece', 'start', 'other']);
/** Lessons start on the hour or half hour, between these local-to-teacher UTC hours. */
const SLOT_MS = 30 * 60000;
/** Statuses that no longer hold a time slot. */
const FREED = "('cancelled','rejected')";
const ADMIN_STATUS = new Set(['requested', 'confirmed', 'rejected', 'completed']);
const FOR_LEARNER = { rejected: 'cancelled', completed: 'confirmed' };
const clean = (text) => String(text ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, 400);

export function ensureTutoringTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS lesson_bookings (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, starts_at INTEGER NOT NULL, minutes INTEGER NOT NULL,
      focus TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'requested',
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS lesson_bookings_owner ON lesson_bookings(owner);
    CREATE INDEX IF NOT EXISTS lesson_bookings_start ON lesson_bookings(starts_at);
  `);
  // Where the teacher sends the video link. Added after the first version of the table.
  const columns = new Set(db.prepare('PRAGMA table_info(lesson_bookings)').all().map((c) => c.name));
  if (!columns.has('contact')) db.exec("ALTER TABLE lesson_bookings ADD COLUMN contact TEXT NOT NULL DEFAULT ''");
  // Video call or in person, and the verified school that covered the lesson.
  if (!columns.has('format')) db.exec("ALTER TABLE lesson_bookings ADD COLUMN format TEXT NOT NULL DEFAULT 'video'");
  if (!columns.has('school')) db.exec("ALTER TABLE lesson_bookings ADD COLUMN school TEXT");
  // Times the teacher has blocked off on the dashboard: no lesson can be booked in them.
  db.exec(`
    CREATE TABLE IF NOT EXISTS lesson_blocks (
      id TEXT PRIMARY KEY, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL,
      note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS lesson_blocks_end ON lesson_blocks(ends_at);
  `);
  // Sign-ins from an earlier version of the admin screen; no longer used.
  db.exec('DROP TABLE IF EXISTS admin_sessions');
  // The fee in won, fixed when the lesson was requested. 0 = free or no price set.
  if (!columns.has('amount')) db.exec('ALTER TABLE lesson_bookings ADD COLUMN amount INTEGER NOT NULL DEFAULT 0');
}

/** Lesson prices in won, or null when the teacher has not set them. */
export function lessonPrices(config) {
  const p = config?.lessonPay;
  return p?.price30 && p?.price60 ? { 30: p.price30, 60: p.price60 } : null;
}

/** Where to send a lesson fee, or null when the account is not set up. */
function payee(config) {
  const p = config?.lessonPay;
  return p?.bank && p?.account && p?.holder ? { bank: p.bank, account: p.account, holder: p.holder } : null;
}

/** Whether [start, start+minutes) runs into another live booking. */
function clashes(db, id, start, minutes) {
  const end = start + minutes * 60000;
  const rows = db.prepare(`SELECT starts_at,minutes FROM lesson_bookings WHERE id<>? AND status NOT IN ${FREED} AND starts_at<? AND starts_at>?`).all(id, end, start - 3600000);
  if (rows.some((r) => r.starts_at + r.minutes * 60000 > start)) return true;
  return !!db.prepare('SELECT 1 FROM lesson_blocks WHERE starts_at<? AND ends_at>? LIMIT 1').get(end, start);
}

export async function handleTutoring({ req, res, pathname, session, db, config, bodyOf, json, fail, rate }) {
  if (!pathname.startsWith('/api/tutoring/')) return false;
  const owner = session.profile_id;
  if (req.method === 'GET' && pathname === '/api/tutoring/bookings') {
    const rows = db.prepare('SELECT id,starts_at AS startsAt,minutes,focus,format,status,amount FROM lesson_bookings WHERE owner=? ORDER BY starts_at DESC LIMIT 50').all(owner);
    const to = payee(config);
    json(res, 200, {
      bookings: rows.map(({ amount, ...r }) => {
        const status = FOR_LEARNER[r.status] ?? r.status;
        // The account only goes out once the teacher has said yes, and only when there is something to pay.
        const pay = status === 'confirmed' && amount > 0 && to ? { ...to, amount } : null;
        return { ...r, status, pay };
      }),
    });
    return true;
  }
  if (req.method === 'GET' && pathname === '/api/tutoring/taken') {
    // Start times that are already spoken for, so the app can grey them out. No names.
    const now = Date.now();
    const rows = db.prepare(`SELECT starts_at AS startsAt,minutes FROM lesson_bookings WHERE status NOT IN ${FREED} AND starts_at>? AND starts_at<? ORDER BY starts_at`).all(now - 3600000, now + 45 * 86400000);
    // Blocked-off times look the same to learners as booked ones.
    const blocks = db.prepare('SELECT starts_at AS startsAt,(ends_at-starts_at)/60000 AS minutes FROM lesson_blocks WHERE ends_at>? AND starts_at<? ORDER BY starts_at').all(now, now + 45 * 86400000);
    json(res, 200, { taken: [...rows, ...blocks].sort((a, b) => a.startsAt - b.startsAt), prices: lessonPrices(config), currency: 'KRW' });
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/tutoring/bookings') {
    rate(`lessons:${owner}`, 20, 86400000);
    const b = await bodyOf(req, 8192);
    const start = Date.parse(b.startsAt);
    if (typeof b.id !== 'string' || !/^[a-z0-9]{8,40}$/.test(b.id)) fail(400, 'Invalid booking.');
    if (!Number.isFinite(start) || start % SLOT_MS !== 0) fail(400, 'Choose a start time on the hour or half hour.');
    if (b.minutes !== 30 && b.minutes !== 60) fail(400, 'Lessons are 30 or 60 minutes.');
    if (!FOCUS.has(b.focus)) fail(400, 'Choose what the lesson is about.');
    const contact = clean(b.contact).slice(0, 120);
    const format = b.format === 'in-person' ? 'in-person' : 'video';
    // Free only with a school pass the server signed; a school name from the app proves nothing.
    const school = readPass(db, b.schoolPass)?.school ?? null;
    const cancelling = b.status === 'cancelled';
    const now = Date.now();
    const existing = db.prepare('SELECT owner,status FROM lesson_bookings WHERE id=?').get(b.id);
    if (existing && existing.owner !== owner) fail(403, 'This booking belongs to someone else.');
    if (cancelling) {
      if (existing) db.prepare("UPDATE lesson_bookings SET status='cancelled',updated_at=? WHERE id=?").run(now, b.id);
      json(res, 200, { id: b.id, status: 'cancelled' });
      return true;
    }
    if (existing) {
      json(res, 200, { id: b.id, status: FOR_LEARNER[existing.status] ?? existing.status });
      return true;
    }
    if (start < now + 3600000) fail(400, 'Choose a time at least an hour from now.');
    if (start > now + 45 * 86400000) fail(400, 'Lessons can be booked up to six weeks ahead.');
    if (contact.length < 3) fail(400, 'Tell your teacher how to reach you.');
    const amount = school ? 0 : lessonPrices(config)?.[b.minutes] ?? 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (clashes(db, b.id, start, b.minutes)) { db.exec('ROLLBACK'); fail(409, 'That time was just taken. Please choose another.'); }
      db.prepare('INSERT INTO lesson_bookings(id,owner,starts_at,minutes,focus,format,school,note,contact,status,amount,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(b.id, owner, start, b.minutes, b.focus, format, school, clean(b.note), contact, 'requested', amount, now, now);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
      throw e;
    }
    // The learner's account ID, when they are signed in (guests have none).
    const account = session.user_id ? db.prepare('SELECT username FROM users WHERE id=?').get(session.user_id)?.username ?? null : null;
    if (config) void notifyTeacher(config, { id: b.id, startsAt: start, minutes: b.minutes, focus: b.focus, format, school, note: clean(b.note), contact, account, amount });
    json(res, 201, { id: b.id, status: 'requested', amount });
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Teacher admin API
// ---------------------------------------------------------------------------

const sha = (text) => createHash('sha256').update(String(text)).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));

/** Whether this account is the teacher's admin account (ADMIN_USER). */
export const isAdminAccount = (config, username) => Boolean(config.adminUser && username && username === config.adminUser);

/**
 * Makes sure the teacher's admin account exists with the password set on the
 * server (ADMIN_USER / ADMIN_PASSWORD). It is an ordinary account, so the
 * teacher logs in on the app's normal log-in screen. Created on startup if
 * missing; if the password on the server changes, the account's password is
 * changed to match and its old sessions end. It has no recovery key: the
 * password lives in the server settings.
 */
export async function ensureAdminAccount(db, config) {
  if (!config.adminUser) return;
  if (!validUsername(config.adminUser) || !validPassword(config.adminPassword)) {
    console.error('ADMIN_USER must be 3–32 letters, numbers or underscores, and ADMIN_PASSWORD at least 10 characters. Admin account not set up.');
    return;
  }
  const user = db.prepare('SELECT id,password FROM users WHERE username=?').get(config.adminUser);
  if (user && (await checkPassword(config.adminPassword, user.password))) return;
  const password = await hashPassword(config.adminPassword);
  const now = Date.now();
  if (user) {
    db.prepare('UPDATE users SET password=?,verified=1 WHERE id=?').run(password, user.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
    console.log(`Admin account "${config.adminUser}": password updated from server settings.`);
    return;
  }
  db.prepare(`INSERT INTO users(id,email,password,verified,created_at,username,recovery_hash,terms_version,terms_accepted_at,backup_enabled) VALUES (?,?,?,1,?,?,?,?,?,0)`)
    .run(randomUUID(), config.adminUser, password, now, config.adminUser, digest(recoveryCode()), POLICY_VERSION, now);
  console.log(`Admin account "${config.adminUser}" created.`);
}

/**
 * /api/admin/*, for the teacher. Allowed for a logged-in session of the
 * admin account (the app's admin screen), or with the long ADMIN_TOKEN (for
 * scripts/lessons.mjs). Checked before any other session handling. Returns
 * false for every other path.
 */
export async function handleAdmin({ req, res, pathname, url, db, config, bodyOf, json, fail, rate, ip, presence }) {
  if (!pathname.startsWith('/api/admin/')) return false;
  if (!config.adminToken && !config.adminUser) fail(404, 'Not found.');
  const raw = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  const session = raw ? sessionFor(db, raw) : null;
  const byAccount = Boolean(session?.user_id) && isAdminAccount(config, session.username);
  const byToken = Boolean(config.adminToken) && same(raw, config.adminToken);
  if (!byAccount && !byToken) {
    rate(`admin-fail:${ip}`, 20, 3600000);
    fail(401, 'Not authorised.');
  }
  if (req.method === 'GET' && pathname === '/api/admin/bookings') {
    const bookings = db
      .prepare(`SELECT b.id,b.starts_at AS startsAt,b.minutes,b.focus,b.format,b.school,b.note,b.contact,b.status,b.amount,
          b.created_at AS createdAt,b.updated_at AS updatedAt,u.username AS account
        FROM lesson_bookings b LEFT JOIN users u ON u.id=b.owner ORDER BY b.starts_at DESC LIMIT 500`)
      .all();
    json(res, 200, { bookings });
    return true;
  }
  if (req.method === 'GET' && pathname === '/api/admin/stats') {
    json(res, 200, { ...installStats(db), ...attentionCounts(db) });
    return true;
  }
  if (req.method === 'GET' && pathname === '/api/admin/blocks') {
    const blocks = db
      .prepare('SELECT id,starts_at AS startsAt,ends_at AS endsAt,note,created_at AS createdAt FROM lesson_blocks WHERE ends_at>? ORDER BY starts_at LIMIT 500')
      .all(Date.now() - 86400000);
    json(res, 200, { blocks });
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/admin/blocks') {
    const b = await bodyOf(req, 2048);
    const start = Number(b.startsAt);
    const end = Number(b.endsAt);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start % SLOT_MS !== 0 || end % SLOT_MS !== 0) fail(400, 'Block on the hour or half hour.');
    if (end <= start) fail(400, 'The end must be after the start.');
    if (end - start > 31 * 86400000) fail(400, 'Block at most 31 days at a time.');
    if (end < Date.now() || start > Date.now() + 366 * 86400000) fail(400, 'Block a time within the next year.');
    const id = randomBytes(10).toString('hex');
    db.prepare('INSERT INTO lesson_blocks(id,starts_at,ends_at,note,created_at) VALUES (?,?,?,?,?)').run(id, start, end, clean(b.note).slice(0, 120), Date.now());
    // Lessons already in that time stay as they are; the teacher decides about them.
    const overlapping = db.prepare(`SELECT COUNT(*) AS n FROM lesson_bookings WHERE status NOT IN ${FREED} AND starts_at<? AND starts_at+minutes*60000>?`).get(end, start).n;
    json(res, 201, { id, startsAt: start, endsAt: end, overlapping });
    return true;
  }
  const blockId = /^\/api\/admin\/blocks\/([a-f0-9]{20})$/.exec(pathname);
  if (req.method === 'DELETE' && blockId) {
    const gone = db.prepare('DELETE FROM lesson_blocks WHERE id=?').run(blockId[1]).changes;
    if (!gone) fail(404, 'Block not found.');
    json(res, 200, { id: blockId[1], deleted: true });
    return true;
  }
  if (await handleAdminSchools({ req, res, pathname, db, bodyOf, json, fail })) return true;
  if (await handleAdminUsers({ req, res, pathname, url, db, config, bodyOf, json, fail, presence })) return true;
  const m = /^\/api\/admin\/bookings\/([a-z0-9]{8,40})$/.exec(pathname);
  if (req.method === 'POST' && m) {
    const b = await bodyOf(req, 1024);
    if (!ADMIN_STATUS.has(b.status)) fail(400, 'Unknown status.');
    const row = db.prepare('SELECT status FROM lesson_bookings WHERE id=?').get(m[1]);
    if (!row) fail(404, 'Booking not found.');
    if (row.status === 'cancelled') fail(409, 'The learner cancelled this lesson.');
    db.prepare('UPDATE lesson_bookings SET status=?,updated_at=? WHERE id=?').run(b.status, Date.now(), m[1]);
    json(res, 200, { id: m[1], status: b.status });
    return true;
  }
  fail(404, 'Not found.');
}

// ---------------------------------------------------------------------------
// New-booking email
// ---------------------------------------------------------------------------

const FOCUS_KO = { tone: '소리', fingers: '운지', piece: '곡 연습', start: '처음 시작', other: '기타' };
/** The contact field holds an email address or a messenger name; only the former can be replied to. */
export const isEmail = (t) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(String(t));
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Emails the teacher about a new request. Never throws: a failed email must not fail the booking. */
export async function notifyTeacher(config, b) {
  if (!config.resendKey || !config.lessonNotifyEmail) return;
  const when = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'full', timeStyle: 'short' }).format(new Date(b.startsAt));
  const rows = [
    ['시간', `${when} (한국 시간)`],
    ['길이', `${b.minutes}분`],
    ['방식', b.format === 'in-person' ? '대면' : '화상'],
    ['내용', FOCUS_KO[b.focus] ?? b.focus],
    ['학생 이메일', b.contact],
    ['계정 ID', b.account ?? '게스트 (계정 없음)'],
    ...(b.school ? [['학교 인증', `${b.school} (무료)`]] : []),
    ...(b.amount ? [['레슨비', `${b.amount.toLocaleString('ko-KR')}원 (확정 후 계좌이체)`]] : []),
    ...(b.note ? [['메모', b.note]] : []),
  ];
  const html = `<div style="font:16px/1.6 -apple-system,system-ui,sans-serif;color:#18181b;max-width:520px">
<h2 style="margin:0 0 12px">새 레슨 신청이 들어왔어요</h2>
<table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#71717a;white-space:nowrap">${k}</td><td style="padding:4px 0">${k === '학생 이메일' && isEmail(v) ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}</table>
${isEmail(b.contact) ? '<p style="margin:12px 0 0;color:#71717a;font-size:14px">이 메일에 답장하면 학생에게 바로 갑니다.</p>' : ''}
<p style="margin:24px 0 0;color:#71717a;font-size:14px">승인은 앱에서 해요: 계정 화면 아래 '관리자 로그인'.</p>
</div>`;
  const text = `새 레슨 신청\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n승인은 앱에서 해요: 계정 화면 아래 '관리자 로그인'.`;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.mailFrom,
        to: [config.lessonNotifyEmail],
        ...(isEmail(b.contact) ? { reply_to: b.contact } : {}),
        subject: `[ClariBuddy] 레슨 신청: ${when}`,
        html,
        text,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) console.error(`Lesson email failed: HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 300)}`);
    else console.log(`Lesson email sent for booking ${b.id}`);
  } catch (e) {
    console.error(`Lesson email failed: ${e?.message ?? e}`);
  }
}
