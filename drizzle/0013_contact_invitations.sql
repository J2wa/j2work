-- One private invitation to create a Careers account. No automatic dispatch or follow-ups.
CREATE TABLE contact_invitations (
  batch TEXT NOT NULL,
  email TEXT COLLATE NOCASE NOT NULL REFERENCES recruiter_contacts(email) ON DELETE CASCADE,
  recruiter TEXT NOT NULL,
  created INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('sending','accepted','uncertain','failed')),
  PRIMARY KEY(batch,email)
);--> statement-breakpoint
CREATE UNIQUE INDEX contact_invitation_once ON contact_invitations(email)
  WHERE state IN ('sending','accepted','uncertain');--> statement-breakpoint
CREATE VIEW bench_contacts AS
SELECT c.email,c.full_name,c.profile,
  (SELECT i.state FROM contact_invitations i WHERE i.email=c.email
    ORDER BY i.created DESC, i.rowid DESC LIMIT 1) AS invite_state
FROM recruiter_contacts c
WHERE NOT EXISTS (SELECT 1 FROM applicants a WHERE lower(trim(a.email))=c.email);
