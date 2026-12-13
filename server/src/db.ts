import { DatabaseSync } from 'node:sqlite'

export type Db = DatabaseSync

export interface UserRow { id: number; email: string; lang: string; created_at: number }
export interface PointRow {
  id: number; name: string; lat: number; lon: number; crops: string; note: string
  status: 'pending' | 'approved' | 'rejected'; requested_by: number | null; created_at: number
}
export interface ForecastRow { point_id: number; body: string; fetched_at: number; expires_at: number; last_modified: string | null }
export interface SubscriptionRow { user_id: number; point_id: number; kinds: string; crops: string }
export interface PushRow { id: number; user_id: number; endpoint: string; p256dh: string; auth: string }

// One file holds everything. Times are milliseconds since the epoch.
export function openDb(path: string): Db {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      lang TEXT NOT NULL DEFAULT 'bg',
      created_at INTEGER NOT NULL
    );
    -- one-time sign-in links, by the hash of their token
    CREATE TABLE IF NOT EXISTS login_links (
      token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
    -- the code in the same mail, for typing into the app that asked for it;
    -- one per address, a few tries only
    CREATE TABLE IF NOT EXISTS login_codes (
      email TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      tries INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    -- the places forecasts are made for; people ask for them, the admin approves
    CREATE TABLE IF NOT EXISTS points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      crops TEXT NOT NULL DEFAULT '[]',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
      requested_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS points_by_status ON points(status);
    -- the latest forecast per point, as MET Norway sent it
    CREATE TABLE IF NOT EXISTS forecasts (
      point_id INTEGER PRIMARY KEY REFERENCES points(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      fetched_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      last_modified TEXT
    );
    -- which warnings a person wants for a point, and what they grow there
    -- besides the point's own crops; both JSON arrays
    CREATE TABLE IF NOT EXISTS subscriptions (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      point_id INTEGER NOT NULL REFERENCES points(id) ON DELETE CASCADE,
      kinds TEXT NOT NULL,
      crops TEXT NOT NULL DEFAULT '[]',
      PRIMARY KEY (user_id, point_id)
    );
    -- a person's devices that take notifications (Web Push)
    CREATE TABLE IF NOT EXISTS push_endpoints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    -- the season so far, day by day, from Open-Meteo
    CREATE TABLE IF NOT EXISTS history (
      point_id INTEGER NOT NULL REFERENCES points(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      temp_min REAL NOT NULL,
      temp_max REAL NOT NULL,
      rain REAL NOT NULL,
      et0 REAL,
      PRIMARY KEY (point_id, date)
    );
    -- when the season was last fetched, and evapotranspiration ahead (JSON by date)
    CREATE TABLE IF NOT EXISTS history_meta (
      point_id INTEGER PRIMARY KEY REFERENCES points(id) ON DELETE CASCADE,
      fetched_at INTEGER NOT NULL,
      et0_ahead TEXT NOT NULL DEFAULT '{}'
    );
    -- each warning is sent once per point, kind, day and level
    CREATE TABLE IF NOT EXISTS sent_alerts (
      point_id INTEGER NOT NULL REFERENCES points(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      date TEXT NOT NULL,
      level INTEGER NOT NULL,
      sent_at INTEGER NOT NULL,
      PRIMARY KEY (point_id, kind, date, level)
    );
  `)
  // databases from before subscribers had crops of their own
  const columns = db.prepare('PRAGMA table_info(subscriptions)').all() as { name: string }[]
  if (!columns.some(column => column.name === 'crops')) db.exec("ALTER TABLE subscriptions ADD COLUMN crops TEXT NOT NULL DEFAULT '[]'")
  return db
}

export function getSetting(db: Db, key: string): string | undefined {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  return row?.value
}

export function setSetting(db: Db, key: string, value: string): void {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
}
