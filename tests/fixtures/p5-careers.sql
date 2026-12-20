-- Isolated Careers test database only.
CREATE TABLE p5_nonces(id TEXT PRIMARY KEY, at INTEGER);
CREATE TABLE p5_recruiters(actor TEXT PRIMARY KEY REFERENCES applicants, employee TEXT UNIQUE NOT NULL);
CREATE TABLE p5_profiles(
 applicant TEXT PRIMARY KEY REFERENCES applicants, skills TEXT, languages TEXT, zone TEXT,
 hours REAL, confirmed INTEGER, vetting TEXT DEFAULT 'pending', examiner TEXT,
 ambiguous INTEGER NOT NULL DEFAULT 0);
CREATE TABLE p5_outreach(id TEXT PRIMARY KEY, applicant TEXT REFERENCES applicants,
 recruiter TEXT REFERENCES applicants, hours REAL, state TEXT, created INTEGER);
CREATE TABLE p5_exits(employee TEXT PRIMARY KEY, exit_id TEXT UNIQUE);
CREATE TRIGGER p5_withdraw AFTER UPDATE OF talent_pool_opt_in ON applicants
WHEN NEW.talent_pool_opt_in=0 BEGIN
 UPDATE p5_profiles SET confirmed=NULL WHERE applicant=NEW.id;
 UPDATE p5_outreach SET state='suppressed' WHERE applicant=NEW.id AND state='queued';
END;
-- Owner sequence also increments for a withdrawal from the legacy profile form.
ALTER TABLE p5_profiles ADD COLUMN ref TEXT;
CREATE UNIQUE INDEX p5_profile_id ON p5_profiles(ref);
ALTER TABLE p5_profiles ADD COLUMN seq INTEGER DEFAULT 1;
CREATE TRIGGER p5_change AFTER UPDATE OF confirmed,ambiguous,vetting ON p5_profiles BEGIN
 UPDATE p5_profiles SET seq=OLD.seq+1 WHERE applicant=NEW.applicant;
END;
CREATE TABLE p5_events(id TEXT PRIMARY KEY, ref TEXT, sequence INTEGER, time TEXT, sent INTEGER DEFAULT 0, UNIQUE(ref,sequence));
