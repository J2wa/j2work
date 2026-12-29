ALTER TABLE jobs ADD COLUMN intake_form TEXT;
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN submitted_answers TEXT;
--> statement-breakpoint
CREATE TABLE talent_cards (
 applicant TEXT PRIMARY KEY REFERENCES applicants(id) ON DELETE CASCADE,
 details TEXT NOT NULL,
 revision TEXT NOT NULL,
 verified_by TEXT REFERENCES applicants(id) ON DELETE SET NULL,
 verified_at INTEGER
);
--> statement-breakpoint
CREATE TABLE intake_templates (
 name TEXT PRIMARY KEY COLLATE NOCASE,
 form TEXT NOT NULL,
 owner TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE recruitment_actions (
 applicant TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('shortlist','invite','assessment')),
 item TEXT NOT NULL,
 owner TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
 created INTEGER NOT NULL,
 PRIMARY KEY (applicant, kind, item)
);
--> statement-breakpoint
CREATE TABLE recruitment_searches (
 owner TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 filters TEXT NOT NULL,
 PRIMARY KEY(owner,name)
);
