-- Private sourcing records only. No applicant, account, invitation or outreach side effects.
CREATE TABLE recruiter_contacts (
  email TEXT PRIMARY KEY NOT NULL COLLATE NOCASE CHECK(length(email) BETWEEN 3 AND 254),
  full_name TEXT NOT NULL CHECK(length(trim(full_name)) > 0),
  profile TEXT NOT NULL CHECK(json_valid(profile)),
  imported_by TEXT NOT NULL,
  imported_at INTEGER NOT NULL
);
