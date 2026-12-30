ALTER TABLE jobs ADD COLUMN opportunity_type TEXT;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN pay_unit TEXT;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN pay_summary_note TEXT;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN eligible_country TEXT;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN languages_text TEXT;
--> statement-breakpoint
CREATE TABLE intake_drafts (
  applicant_id TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
  scope_key TEXT NOT NULL,
  spec_version TEXT NOT NULL,
  card_revision TEXT NOT NULL,
  draft_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (applicant_id, scope_key)
);
--> statement-breakpoint
CREATE INDEX idx_intake_drafts_expires_at ON intake_drafts(expires_at);
--> statement-breakpoint
CREATE TABLE application_activity_events (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  label TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_app_activity_app_created ON application_activity_events(application_id, created_at);
--> statement-breakpoint
CREATE TABLE careers_funnel_events (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL CHECK(event_name IN ('role_view','application_start','application_step_exit','application_submit','upload_failure','first_recruiter_review')),
  device_class TEXT NOT NULL CHECK(device_class IN ('mobile','desktop','unknown')),
  flow_type TEXT NOT NULL CHECK(flow_type IN ('standard','project','unknown')),
  step_index INTEGER,
  duration_ms INTEGER,
  job_id TEXT REFERENCES jobs(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_careers_funnel_event_created ON careers_funnel_events(event_name, created_at);
