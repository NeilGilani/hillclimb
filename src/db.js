import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,          -- public key used in the snippet
  name TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT '',   -- if set, public requests must come from this host
  brand TEXT NOT NULL DEFAULT '',    -- voice, audience, facts the AI may rely on
  auto_approve INTEGER NOT NULL DEFAULT 0,
  auto_discover INTEGER NOT NULL DEFAULT 1,
  goal_type TEXT,                    -- site-wide default conversion
  goal_value TEXT,
  pick_token TEXT,
  pick_expires INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS elements (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  selector TEXT NOT NULL,
  url_pattern TEXT NOT NULL DEFAULT '*',
  goal_type TEXT,                    -- click | submit | url | event; null = site default
  goal_value TEXT,
  status TEXT NOT NULL DEFAULT 'active',  -- awaiting | active | paused
  context TEXT NOT NULL DEFAULT '{}',     -- page title, tag, nearby text: what the AI sees
  max_arms INTEGER NOT NULL DEFAULT 4,    -- control + challengers running at once
  holdout REAL NOT NULL DEFAULT 0.1,
  personalize INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS elements_site ON elements(site_id);

CREATE TABLE IF NOT EXISTS variants (
  id TEXT PRIMARY KEY,
  element_id TEXT NOT NULL REFERENCES elements(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  rationale TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,              -- control | pending | live | rejected | retired | archived
  source TEXT NOT NULL,              -- original | ai | human
  generation INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',     -- why it was retired, etc.
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS variants_element ON variants(element_id);

-- One row per (visitor, variant) the visitor was assigned. A visitor keeps
-- their variant until it stops running, then gets a new row.
CREATE TABLE IF NOT EXISTS assignments (
  element_id TEXT NOT NULL REFERENCES elements(id) ON DELETE CASCADE,
  vid TEXT NOT NULL,
  variant_id TEXT NOT NULL,
  segment TEXT NOT NULL DEFAULT '',
  assigned_at INTEGER NOT NULL,
  exposed_at INTEGER,                -- the variant was actually seen
  converted_at INTEGER,
  PRIMARY KEY (element_id, vid, variant_id)
);
CREATE INDEX IF NOT EXISTS assignments_variant ON assignments(element_id, variant_id);

CREATE TABLE IF NOT EXISTS log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  element_id TEXT NOT NULL REFERENCES elements(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS log_element ON log(element_id, id);
`;

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);

  const cache = new Map();
  const stmt = (sql) => {
    let s = cache.get(sql);
    if (!s) {
      s = db.prepare(sql);
      cache.set(sql, s);
    }
    return s;
  };

  return {
    get: (sql, ...params) => stmt(sql).get(...params),
    all: (sql, ...params) => stmt(sql).all(...params),
    run: (sql, ...params) => stmt(sql).run(...params),
    tx(fn) {
      db.exec('BEGIN');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => db.close(),
  };
}
