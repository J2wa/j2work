-- Opt-in only. Legacy language tags, profiles, applications and vetting remain untouched.
CREATE TABLE linguist_cards (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
 language TEXT COLLATE NOCASE NOT NULL, variety TEXT COLLATE NOCASE NOT NULL, details TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1, updated INTEGER NOT NULL,
 UNIQUE(owner,language,variety)
);
--> statement-breakpoint
CREATE TABLE linguist_exams (
 id TEXT PRIMARY KEY, job TEXT REFERENCES jobs(id) ON DELETE CASCADE,
 language TEXT COLLATE NOCASE NOT NULL, spec TEXT NOT NULL, created INTEGER NOT NULL,
 author TEXT REFERENCES applicants(id) ON DELETE SET NULL, active INTEGER NOT NULL DEFAULT 1,
 required INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX linguist_job_requirement ON linguist_exams(job) WHERE required=1 AND active=1;
--> statement-breakpoint
CREATE TABLE linguist_attempts (
 id TEXT PRIMARY KEY, card TEXT NOT NULL REFERENCES linguist_cards(id) ON DELETE CASCADE,
 track TEXT NOT NULL, label TEXT NOT NULL, version TEXT NOT NULL,
 tasks TEXT NOT NULL, answers TEXT, state TEXT NOT NULL, created INTEGER NOT NULL,
 submitted INTEGER, decided INTEGER, feedback TEXT, score INTEGER,
 assigned TEXT REFERENCES applicants(id) ON DELETE SET NULL, claimed INTEGER, appeal TEXT,
 double_review INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX linguist_open ON linguist_attempts(card,track)
 WHERE state IN ('Draft','Submitted','Second review','Adjudication','Appealed');
--> statement-breakpoint
CREATE INDEX linguist_results ON linguist_attempts(card,state,track);
--> statement-breakpoint
CREATE TABLE linguist_reviews (
 attempt TEXT NOT NULL REFERENCES linguist_attempts(id) ON DELETE CASCADE,
 reviewer TEXT NOT NULL REFERENCES applicants(id), created INTEGER NOT NULL,
 result TEXT NOT NULL, PRIMARY KEY(attempt,reviewer)
);
--> statement-breakpoint
CREATE TABLE linguist_audio (
 attempt TEXT NOT NULL REFERENCES linguist_attempts(id) ON DELETE CASCADE,
 slot INTEGER NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL, expires INTEGER NOT NULL,
 PRIMARY KEY(attempt,slot)
);
--> statement-breakpoint
CREATE INDEX linguist_expiry ON linguist_audio(expires);
