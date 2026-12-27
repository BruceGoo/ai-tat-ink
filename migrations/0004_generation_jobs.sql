-- backend-contract.md table 2: one row per generation, metadata only — never images
-- (the site stores no images; the provider's urls are delivered to the browser).
-- (Numbered 0004 here: the contract's 0002 slot is taken by the platform's shipsite_events.)
CREATE TABLE IF NOT EXISTS generation_jobs (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  idea TEXT NOT NULL,
  style TEXT NOT NULL,
  placement TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'free',
  replicate_prediction_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_jobs_subject ON generation_jobs (subject, created_at);
