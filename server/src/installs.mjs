/**
 * Install counting.
 *
 * On its first launch a store build sends one random install number and its
 * platform (POST /api/installs). Nothing else is sent: no account, session
 * or device identifier, so a row cannot be tied to a person. Sending the
 * same number again changes nothing, which makes retries safe. A reinstall
 * starts with a new number and counts again, like a store download would.
 */
const PLATFORMS = new Set(['ios', 'android']);
const ID = /^[a-z0-9-]{16,64}$/;

export function ensureInstallsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS installs (
      id TEXT PRIMARY KEY, platform TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS installs_created ON installs(created_at);
  `);
}

/** POST /api/installs {id, platform}. Needs no session. Returns false for every other path. */
export async function handleInstalls({ req, res, pathname, db, bodyOf, json, fail, rate, ip }) {
  if (pathname !== '/api/installs') return false;
  if (req.method !== 'POST') fail(405, 'Use POST for this action.');
  rate(`installs:${ip}`, 20, 3600000);
  const body = await bodyOf(req, 512);
  const id = String(body.id ?? '').toLowerCase();
  const platform = String(body.platform ?? '');
  if (!ID.test(id) || !PLATFORMS.has(platform)) fail(400, 'Invalid install.');
  db.prepare('INSERT OR IGNORE INTO installs (id, platform, created_at) VALUES (?, ?, ?)').run(id, platform, Date.now());
  json(res, 201, { ok: true });
  return true;
}

/** The numbers on the teacher dashboard. Days are counted in Korean time. */
export function installStats(db, now = Date.now()) {
  const KST = 9 * 3600000;
  const startOfToday = Math.floor((now + KST) / 86400000) * 86400000 - KST;
  const count = (sql, ...args) => db.prepare(sql).get(...args).n;
  const byPlatform = Object.fromEntries(
    db.prepare('SELECT platform, COUNT(*) AS n FROM installs GROUP BY platform').all().map((r) => [r.platform, r.n])
  );
  return {
    installs: {
      total: count('SELECT COUNT(*) AS n FROM installs'),
      ios: byPlatform.ios ?? 0,
      android: byPlatform.android ?? 0,
      today: count('SELECT COUNT(*) AS n FROM installs WHERE created_at >= ?', startOfToday),
      last7Days: count('SELECT COUNT(*) AS n FROM installs WHERE created_at >= ?', startOfToday - 6 * 86400000),
    },
    accounts: count('SELECT COUNT(*) AS n FROM users'),
    bookings: count('SELECT COUNT(*) AS n FROM lesson_bookings'),
  };
}
