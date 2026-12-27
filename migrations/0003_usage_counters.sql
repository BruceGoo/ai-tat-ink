-- backend-contract.md table 1: the quota ledger. One row per subject (anonymous visitor
-- hash or account id) and period — day key "YYYY-MM-DD" for the anonymous daily limit,
-- month key "YYYY-MM" for the signed-in monthly and plan quotas. tier: anon | member_free
-- | <tier id>. Rows older than 90 days are pruned by the Worker.
CREATE TABLE IF NOT EXISTS usage_counters (
  subject TEXT NOT NULL,
  period TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (subject, period)
);
