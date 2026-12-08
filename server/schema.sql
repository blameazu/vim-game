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
