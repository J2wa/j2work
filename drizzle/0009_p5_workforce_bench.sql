-- Production P5 workforce bench schema (idempotent Turso/libSQL migration).
-- Omits nothing needed at runtime; compatible with re-running tests/fixtures/p5-careers.sql.
CREATE TABLE IF NOT EXISTS p5_nonces (
  id TEXT PRIMARY KEY,
  at INTEGER
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS p5_recruiters (
  actor TEXT PRIMARY KEY REFERENCES applicants,
  employee TEXT UNIQUE NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS p5_profiles (
  applicant TEXT PRIMARY KEY REFERENCES applicants,
  skills TEXT,
  languages TEXT,
  zone TEXT,
  hours REAL,
  confirmed INTEGER,
  vetting TEXT DEFAULT 'pending',
  examiner TEXT,
  ambiguous INTEGER NOT NULL DEFAULT 0,
  ref TEXT,
  seq INTEGER DEFAULT 1
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS p5_profile_id ON p5_profiles(ref);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS p5_outreach (
  id TEXT PRIMARY KEY,
  applicant TEXT REFERENCES applicants,
  recruiter TEXT REFERENCES applicants,
  hours REAL,
  state TEXT,
  created INTEGER
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS p5_exits (
  employee TEXT PRIMARY KEY,
  exit_id TEXT UNIQUE
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS p5_events (
  id TEXT PRIMARY KEY,
  ref TEXT,
  sequence INTEGER,
  time TEXT,
  sent INTEGER DEFAULT 0,
  UNIQUE(ref, sequence)
);--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS p5_withdraw AFTER UPDATE OF talent_pool_opt_in ON applicants
WHEN NEW.talent_pool_opt_in=0 BEGIN
  UPDATE p5_profiles SET confirmed=NULL WHERE applicant=NEW.id;
  UPDATE p5_outreach SET state='suppressed' WHERE applicant=NEW.id AND state='queued';
END;--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS p5_change AFTER UPDATE OF confirmed,ambiguous,vetting ON p5_profiles BEGIN
  UPDATE p5_profiles SET seq=OLD.seq+1 WHERE applicant=NEW.applicant;
END;
