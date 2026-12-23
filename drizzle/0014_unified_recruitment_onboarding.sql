-- Additive migration for unified Careers-to-Workzone recruitment onboarding sync.
-- Does not alter existing applicants, applications, credentials, or consent records.
CREATE TABLE IF NOT EXISTS careers_onboarding_sync (
  applicant_id TEXT PRIMARY KEY REFERENCES applicants(id) ON DELETE CASCADE,
  onboarding_id TEXT NOT NULL,
  workzone_user_id TEXT,
  onboarding_status TEXT NOT NULL CHECK(onboarding_status IN (
    'shortlisted',
    'onboarding_invited',
    'email_verified',
    'contract_pending',
    'ready_for_activation',
    'active_assigned',
    'expired',
    'failed',
    'withdrawn',
    'cancelled'
  )),
  status_reason TEXT NOT NULL DEFAULT '',
  target_project_id TEXT,
  target_project_name TEXT,
  target_project_role TEXT,
  last_sequence INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_careers_onboarding_status
  ON careers_onboarding_sync(onboarding_status, updated_at DESC);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS careers_workzone_inbox_events (
  event_id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  applicant_id TEXT NOT NULL,
  onboarding_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  received_at INTEGER NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_careers_wz_inbox_applicant
  ON careers_workzone_inbox_events(applicant_id, onboarding_id, sequence DESC);
