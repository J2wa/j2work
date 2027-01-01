CREATE TABLE domain_expert_proofs (
  id TEXT PRIMARY KEY,
  applicant_id TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  credential_title TEXT NOT NULL,
  proof_summary TEXT NOT NULL,
  supporting_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  reviewer_notes TEXT,
  reviewed_by TEXT REFERENCES applicants(id) ON DELETE SET NULL,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(applicant_id, domain)
);
--> statement-breakpoint
CREATE INDEX domain_proofs_status_idx ON domain_expert_proofs(status, updated_at);
--> statement-breakpoint
CREATE TABLE domain_expert_proof_files (
  id TEXT PRIMARY KEY,
  proof_id TEXT NOT NULL REFERENCES domain_expert_proofs(id) ON DELETE CASCADE,
  applicant_id TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX domain_proof_files_proof_idx ON domain_expert_proof_files(proof_id);
