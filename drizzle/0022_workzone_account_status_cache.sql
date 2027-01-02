CREATE TABLE workzone_account_status_cache (
  cache_key TEXT PRIMARY KEY,
  applicant_id TEXT REFERENCES applicants(id) ON DELETE CASCADE,
  normalized_email TEXT,
  status TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  verified_binding INTEGER NOT NULL DEFAULT 0,
  can_onboard_new INTEGER NOT NULL DEFAULT 0,
  can_review_existing INTEGER NOT NULL DEFAULT 0,
  workzone_account_json TEXT,
  checked_by TEXT REFERENCES applicants(id) ON DELETE SET NULL,
  checked_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX wz_account_cache_applicant_idx ON workzone_account_status_cache(applicant_id);
--> statement-breakpoint
CREATE INDEX wz_account_cache_email_idx ON workzone_account_status_cache(normalized_email);
