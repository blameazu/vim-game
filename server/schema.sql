-- Accounts and cloud saves for Vim Path Coach (Cloudflare D1, SQLite).
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  pass TEXT NOT NULL,          -- pbkdf2$iterations$salt$hash
  recovery TEXT NOT NULL,      -- same format, for the recovery code
  fails INTEGER NOT NULL DEFAULT 0,
  fail_from INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,      -- SHA-256 of the session token
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hits (
  key TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hits_key ON hits(key, at);
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,          -- bug, idea or other
  message TEXT NOT NULL,
  level TEXT,                  -- the level open when it was sent, if any
  lang TEXT,
  agent TEXT,                  -- browser, to reproduce bugs
  user_id INTEGER              -- signed-in player, if any
);
-- Leaderboard (stage 9): each player's best play of each main level.
CREATE TABLE IF NOT EXISTS scores (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level TEXT NOT NULL,
  version INTEGER NOT NULL,    -- level version; older versions are not ranked
  keys INTEGER NOT NULL,
  verified INTEGER NOT NULL,   -- 1: the server replayed the keys (movement levels)
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, level)
);
CREATE INDEX IF NOT EXISTS scores_level ON scores(level, version, keys);
-- How far each player got: finished main levels and the furthest one.
CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  done INTEGER NOT NULL,
  furthest INTEGER NOT NULL,   -- index in the main level list
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS progress_rank ON progress(done DESC, furthest DESC);
-- Anonymous level stats (stage 13): totals per level version only. No user, IP or keys pressed.
CREATE TABLE IF NOT EXISTS level_stats (
  level TEXT NOT NULL,
  version INTEGER NOT NULL,
  starts INTEGER NOT NULL DEFAULT 0,
  finishes INTEGER NOT NULL DEFAULT 0,
  quits INTEGER NOT NULL DEFAULT 0,
  keys INTEGER NOT NULL DEFAULT 0,    -- total keys of the finishes
  hints INTEGER NOT NULL DEFAULT 0,   -- finishes after a hint
  stars3 INTEGER NOT NULL DEFAULT 0,  -- finishes with 3 stars
  PRIMARY KEY (level, version)
);
