import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from './auth.mjs';
import { eraseIdentity } from './privacy.mjs';

/**
 * Account management for the teacher's admin account, under /api/admin:
 *
 *   users      list and search accounts; one account in detail
 *              (progress summary, lessons, support messages, reports)
 *   actions    temporary password, sign out everywhere, suspend / lift,
 *              delete. Never on the admin account itself.
 *   tickets    support messages: read, reply (shown in the learner's app),
 *              close
 *   reports    practice-room reports: mark reviewed
 *   log        every action above, with when and on whom
 *
 * A "profile id" is an account's user id, or a guest's random id: support
 * messages, reports and suspensions can concern guests too.
 */
const clean = (text, max) => String(text ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);

export function ensureAdminTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_log (
      id TEXT PRIMARY KEY, at INTEGER NOT NULL, action TEXT NOT NULL,
      target TEXT, target_name TEXT, detail TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS admin_log_at ON admin_log(at);
  `);
}

/** Readable, 12 characters, no look-alikes (0/O, 1/l/I). */
function temporaryPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(12);
  let out = '';
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8)}`;
}

function progressSummary(row) {
  if (!row) return null;
  let s = {};
  try {
    s = JSON.parse(row.state) ?? {};
  } catch {
    s = {};
  }
  const progress = s.progress && typeof s.progress === 'object' ? s.progress : {};
  return {
    xp: Number(s.xp) || 0,
    streak: Number(s.streak) || 0,
    level: typeof s.level === 'string' ? s.level : null,
    lastActiveDay: typeof s.lastActiveDay === 'string' ? s.lastActiveDay : null,
    itemsPlayed: Object.keys(progress).length,
    scores: Array.isArray(s.scores) ? s.scores.length : 0,
    updatedAt: row.updated_at,
  };
}

/**
 * Handles the account-management paths. Called by handleAdmin after it has
 * checked the caller is the admin. Returns false for paths it does not own.
 */
export async function handleAdminUsers({ req, res, pathname, url, db, config, bodyOf, json, fail, presence }) {
  const log = (action, target, targetName, detail = '') =>
    db.prepare('INSERT INTO admin_log(id,at,action,target,target_name,detail) VALUES (?,?,?,?,?,?)').run(randomUUID(), Date.now(), action, target, targetName, detail);
  const nameOf = (id) => db.prepare('SELECT username FROM users WHERE id=?').get(id)?.username ?? null;
  const isAdmin = (username) => Boolean(config.adminUser && username === config.adminUser);
  const kick = (profileId) => {
    db.prepare('DELETE FROM sessions WHERE profile_id=?').run(profileId);
    presence?.disconnect(profileId);
  };

  // ---- Accounts --------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/admin/users') {
    const q = clean(url.searchParams.get('q'), 32).toLowerCase();
    const offset = Math.max(0, Math.min(100000, Number(url.searchParams.get('offset')) || 0));
    const where = q ? "WHERE u.username LIKE ? ESCAPE '\\'" : '';
    const args = q ? [`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`] : [];
    const total = db.prepare(`SELECT COUNT(*) AS n FROM users u ${where}`).get(...args).n;
    const rows = db
      .prepare(
        `SELECT u.id,u.username,u.created_at AS createdAt,u.banned,u.backup_enabled AS backupEnabled,
          p.state,p.updated_at,
          (SELECT COUNT(*) FROM lesson_bookings b WHERE b.owner=u.id) AS lessons,
          (SELECT COUNT(*) FROM support_tickets t WHERE t.owner=u.id AND t.status='open') AS openTickets,
          (SELECT COUNT(*) FROM reports r WHERE r.target=u.id AND r.reviewed=0) AS reports,
          (SELECT MAX(expires_at) FROM sessions s WHERE s.user_id=u.id) AS sessionUntil
        FROM users u LEFT JOIN progress p ON p.user_id=u.id ${where}
        ORDER BY u.created_at DESC LIMIT 50 OFFSET ?`
      )
      .all(...args, offset);
    const users = rows.map(({ state, updated_at, ...u }) => ({
      ...u,
      banned: !!u.banned,
      backupEnabled: !!u.backupEnabled,
      admin: isAdmin(u.username),
      progress: progressSummary(state ? { state, updated_at } : null),
    }));
    json(res, 200, { users, total, offset });
    return true;
  }

  const one = /^\/api\/admin\/users\/([A-Za-z0-9-]{8,64})(?:\/(password|signout|suspend))?$/.exec(pathname);
  if (one) {
    const id = one[1];
    const action = one[2];
    const user = db.prepare('SELECT id,username,created_at,banned,backup_enabled,terms_version FROM users WHERE id=?').get(id);
    const suspended = !!db.prepare('SELECT 1 FROM identity_bans WHERE id=?').get(id) || !!user?.banned;

    if (req.method === 'GET' && !action) {
      if (!user) fail(404, 'Account not found.');
      const progress = progressSummary(db.prepare('SELECT state,updated_at FROM progress WHERE user_id=?').get(id));
      const bookings = db
        .prepare('SELECT id,starts_at AS startsAt,minutes,status,amount,contact,note,created_at AS createdAt FROM lesson_bookings WHERE owner=? ORDER BY starts_at DESC LIMIT 50')
        .all(id);
      const tickets = db
        .prepare('SELECT id,category,message,response,status,created_at AS createdAt,updated_at AS updatedAt FROM support_tickets WHERE owner=? ORDER BY created_at DESC LIMIT 50')
        .all(id);
      const reportsAgainst = db.prepare('SELECT id,reason,reviewed,created_at AS createdAt FROM reports WHERE target=? ORDER BY created_at DESC LIMIT 50').all(id);
      const reportsMade = db.prepare('SELECT COUNT(*) AS n FROM reports WHERE owner=?').get(id).n;
      const sessions = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id=? AND expires_at>?').get(id, Date.now()).n;
      json(res, 200, {
        user: {
          id: user.id,
          username: user.username,
          createdAt: user.created_at,
          banned: suspended,
          backupEnabled: !!user.backup_enabled,
          admin: isAdmin(user.username),
          termsVersion: user.terms_version,
        },
        progress,
        bookings,
        tickets,
        reportsAgainst,
        reportsMade,
        sessions,
      });
      return true;
    }

    // Everything below changes an account; never the admin account itself.
    if (user && isAdmin(user.username)) fail(409, 'The admin account is managed in the server settings.');

    if (req.method === 'POST' && action === 'password') {
      if (!user) fail(404, 'Account not found.');
      const password = temporaryPassword();
      db.prepare('UPDATE users SET password=? WHERE id=?').run(await hashPassword(password), id);
      kick(id);
      log('password', id, user.username);
      // Shown to the teacher once, to pass on to the learner. Not stored anywhere.
      json(res, 200, { password });
      return true;
    }
    if (req.method === 'POST' && action === 'signout') {
      if (!user) fail(404, 'Account not found.');
      const n = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE profile_id=?').get(id).n;
      kick(id);
      log('signout', id, user.username, `${n} sessions`);
      json(res, 200, { ended: n });
      return true;
    }
    if (req.method === 'POST' && action === 'suspend') {
      // Works for guests too (a practice-room report can name one).
      const b = await bodyOf(req, 1024);
      const on = b.suspended !== false;
      if (!user && !db.prepare('SELECT 1 FROM sessions WHERE profile_id=? UNION SELECT 1 FROM reports WHERE target=? UNION SELECT 1 FROM identity_bans WHERE id=?').get(id, id, id)) fail(404, 'Account not found.');
      db.exec('BEGIN IMMEDIATE');
      try {
        if (on) db.prepare('INSERT OR REPLACE INTO identity_bans(id,created_at) VALUES (?,?)').run(id, Date.now());
        else db.prepare('DELETE FROM identity_bans WHERE id=?').run(id);
        if (user) db.prepare('UPDATE users SET banned=? WHERE id=?').run(on ? 1 : 0, id);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      if (on) kick(id);
      log(on ? 'suspend' : 'unsuspend', id, user?.username ?? null, clean(b.reason, 200));
      json(res, 200, { id, suspended: on });
      return true;
    }
    if (req.method === 'DELETE' && !action) {
      if (!user) fail(404, 'Account not found.');
      const b = await bodyOf(req, 1024);
      // The teacher types the account ID to confirm, so a slip can't delete the wrong one.
      if (String(b.confirm ?? '').trim().toLowerCase() !== user.username) fail(400, 'Type the account ID to confirm.');
      eraseIdentity(db, id, true);
      presence?.disconnect(id);
      log('delete', id, user.username);
      json(res, 200, { id, deleted: true });
      return true;
    }
    fail(405, 'Not allowed.');
  }

  // ---- Support messages ------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/admin/tickets') {
    const open = url.searchParams.get('status') !== 'all';
    const tickets = db
      .prepare(
        `SELECT t.id,t.owner,t.category,t.message,t.response,t.status,t.created_at AS createdAt,t.updated_at AS updatedAt,u.username AS account
        FROM support_tickets t LEFT JOIN users u ON u.id=t.owner ${open ? "WHERE t.status='open'" : ''}
        ORDER BY t.created_at DESC LIMIT 200`
      )
      .all();
    json(res, 200, { tickets });
    return true;
  }
  const ticket = /^\/api\/admin\/tickets\/([A-Za-z0-9-]{8,64})$/.exec(pathname);
  if (req.method === 'POST' && ticket) {
    const b = await bodyOf(req, 8192);
    const row = db.prepare('SELECT owner FROM support_tickets WHERE id=?').get(ticket[1]);
    if (!row) fail(404, 'Message not found.');
    const response = clean(b.response, 2000);
    if (b.close !== true && !response) fail(400, 'Write a reply, or close the message without one.');
    db.prepare("UPDATE support_tickets SET response=COALESCE(?,response),status='resolved',updated_at=? WHERE id=?").run(response || null, Date.now(), ticket[1]);
    log(response ? 'reply' : 'close', row.owner, nameOf(row.owner), response.slice(0, 200));
    json(res, 200, { id: ticket[1], status: 'resolved' });
    return true;
  }

  // ---- Practice-room reports -------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/admin/reports') {
    const reports = db
      .prepare(
        `SELECT r.id,r.owner,r.target,r.reason,r.reviewed,r.created_at AS createdAt,
          o.username AS ownerName,t.username AS targetName,
          (SELECT COUNT(*) FROM reports x WHERE x.target=r.target) AS targetReports,
          EXISTS(SELECT 1 FROM identity_bans b WHERE b.id=r.target) AS targetSuspended
        FROM reports r LEFT JOIN users o ON o.id=r.owner LEFT JOIN users t ON t.id=r.target
        ORDER BY r.reviewed, r.created_at DESC LIMIT 200`
      )
      .all()
      .map((r) => ({ ...r, reviewed: !!r.reviewed, targetSuspended: !!r.targetSuspended }));
    json(res, 200, { reports });
    return true;
  }
  const report = /^\/api\/admin\/reports\/([A-Za-z0-9-]{8,64})$/.exec(pathname);
  if (req.method === 'POST' && report) {
    const row = db.prepare('SELECT target FROM reports WHERE id=?').get(report[1]);
    if (!row) fail(404, 'Report not found.');
    db.prepare('UPDATE reports SET reviewed=1 WHERE id=?').run(report[1]);
    log('review', row.target, nameOf(row.target));
    json(res, 200, { id: report[1], reviewed: true });
    return true;
  }

  // ---- Log ---------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/admin/log') {
    const entries = db.prepare('SELECT id,at,action,target,target_name AS targetName,detail FROM admin_log ORDER BY at DESC LIMIT 200').all();
    json(res, 200, { entries });
    return true;
  }
  return false;
}

/** Extra counts for the admin home: what needs attention. */
export function attentionCounts(db) {
  const n = (sql) => db.prepare(sql).get().n;
  return {
    openTickets: n("SELECT COUNT(*) AS n FROM support_tickets WHERE status='open'"),
    newReports: n('SELECT COUNT(*) AS n FROM reports WHERE reviewed=0'),
    suspended: n('SELECT COUNT(*) AS n FROM identity_bans'),
  };
}
