-- AI 纹身生成 参考 Tat Ink: the site's own tables (backend-contract.md). Bound as DB, one per environment.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS plans (
  user_id TEXT PRIMARY KEY,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT,
  subscription_id TEXT,
  current_period_end TEXT,
  credits_total INTEGER NOT NULL DEFAULT 0,
  credits_used INTEGER NOT NULL DEFAULT 0,
  credits_reset_at TEXT,
  pack_credits INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  store_id TEXT NOT NULL DEFAULT '',
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT,
  provider_session_id TEXT,
  provider_order_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS orders_provider_order ON orders (provider_order_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  provider TEXT NOT NULL,
  order_id TEXT NOT NULL,
  event_kind TEXT NOT NULL,
  tier_id TEXT,
  amount_usd REAL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (provider, order_id, event_kind)
);

CREATE TABLE IF NOT EXISTS designs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  prompt TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT '',
  placement TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'cloud',
  r2_key TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS designs_user ON designs (user_id, created_at);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
