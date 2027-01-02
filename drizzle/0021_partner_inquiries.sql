CREATE TABLE partner_inquiries (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  work_email TEXT NOT NULL,
  domains_json TEXT NOT NULL DEFAULT '[]',
  pod_size TEXT NOT NULL,
  timeline TEXT NOT NULL DEFAULT 'this_month',
  workflow_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  reviewer_notes TEXT,
  reviewed_by TEXT REFERENCES applicants(id) ON DELETE SET NULL,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX partner_inquiries_status_created_idx ON partner_inquiries(status, created_at);
