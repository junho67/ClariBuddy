import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      profile_id TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS progress (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      state TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS mail_tokens (
      hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS blocks (owner TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY(owner, target));
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL,
      created_at INTEGER NOT NULL, reviewed INTEGER NOT NULL DEFAULT 0
    );
  `);
  // Additive migration: existing users, progress and sessions stay intact.
  const columns = new Set(db.prepare('PRAGMA table_info(users)').all().map(row=>row.name));
  for (const [name,type] of Object.entries({username:'TEXT',recovery_hash:'TEXT',terms_version:'TEXT',terms_accepted_at:'INTEGER',backup_enabled:'INTEGER NOT NULL DEFAULT 0'})) {
    if (!columns.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username) WHERE username IS NOT NULL;
    CREATE TABLE IF NOT EXISTS consents (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, version TEXT NOT NULL, accepted_at INTEGER NOT NULL,
      PRIMARY KEY(user_id,kind)
    );
    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, category TEXT NOT NULL, message TEXT NOT NULL,
      response TEXT, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS identity_bans (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
  `);
  const version=db.prepare('PRAGMA user_version').get().user_version;
  if(version<2)db.exec('PRAGMA user_version = 2');
  return db;
}

export function takeLimit(db, key, maximum, windowMs) {
  const now = Date.now();
  const row = db.prepare(`INSERT INTO limits(key,count,expires_at) VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET
    count=CASE WHEN expires_at <= ? THEN 1 ELSE count+1 END,
    expires_at=CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
    RETURNING count`).get(key, now + windowMs, now, now);
  return row.count <= maximum;
}
