-- Independent opt-in cases. No applicant, job, assessment or payroll records are rewritten.
CREATE TABLE verification_templates(
 id TEXT PRIMARY KEY, spec TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
 author TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE verification_cases(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
 template TEXT NOT NULL, spec TEXT NOT NULL, attempt INTEGER NOT NULL,
 state TEXT NOT NULL, form TEXT, sections TEXT NOT NULL DEFAULT '[]', decisions TEXT NOT NULL DEFAULT '{}', sharing INTEGER NOT NULL DEFAULT 0,
 resume_ref TEXT, created INTEGER NOT NULL, submitted INTEGER, completed INTEGER, expires INTEGER NOT NULL,
 UNIQUE(owner,template,attempt)
);
--> statement-breakpoint
CREATE INDEX verification_queue ON verification_cases(state,submitted);
--> statement-breakpoint
CREATE TABLE verification_files(
 id TEXT PRIMARY KEY, subject TEXT NOT NULL, slot TEXT NOT NULL, mime TEXT NOT NULL, seconds REAL,
 created INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX current_verification_file ON verification_files(subject,slot) WHERE status='ready';
--> statement-breakpoint
CREATE INDEX verification_expiration ON verification_files(expires);
--> statement-breakpoint
CREATE TABLE verification_events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, subject TEXT NOT NULL, actor TEXT NOT NULL,
 action TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX verification_history ON verification_events(subject,created);
--> statement-breakpoint
CREATE TABLE verification_reviewers(
 reviewer TEXT PRIMARY KEY REFERENCES applicants(id) ON DELETE CASCADE, granted_by TEXT NOT NULL, granted INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE verification_links(
 digest TEXT PRIMARY KEY, subject TEXT NOT NULL REFERENCES verification_cases(id) ON DELETE CASCADE,
 issued_by TEXT NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX verification_sharing ON verification_links(subject);
