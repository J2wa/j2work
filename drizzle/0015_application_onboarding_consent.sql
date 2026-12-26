-- Explicit applicant decisions only. No backfill and no changes to talent pool settings.
CREATE TABLE application_onboarding_consent (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  applicant_id TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK(decision IN ('approved','withdrawn')),
  notice_version TEXT NOT NULL,
  decided_at INTEGER NOT NULL
);--> statement-breakpoint
CREATE INDEX application_onboarding_latest
  ON application_onboarding_consent(application_id, applicant_id, id);
