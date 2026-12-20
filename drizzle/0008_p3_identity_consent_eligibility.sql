ALTER TABLE `applicants` ADD `email_verified_at` integer;--> statement-breakpoint
ALTER TABLE `applicants` ADD `talent_pool_consent_status` text;--> statement-breakpoint
ALTER TABLE `applicants` ADD `talent_pool_consent_version` text;--> statement-breakpoint
ALTER TABLE `applicants` ADD `talent_pool_consent_decided_at` integer;--> statement-breakpoint
ALTER TABLE `applicants` ADD `talent_pool_withdrawn_at` integer;--> statement-breakpoint
ALTER TABLE `applicants` ADD `skills_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `applicants` ADD `languages_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `applicants` ADD `time_zone` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `applicants` ADD `available_hours_per_week` integer;--> statement-breakpoint
ALTER TABLE `applicants` ADD `availability_confirmed_at` integer;--> statement-breakpoint
ALTER TABLE `applicants` ADD `eligibility_sequence` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `applications` ADD `resume_version_id` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `resume_name` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `intake_source` text DEFAULT 'portal' NOT NULL;--> statement-breakpoint
ALTER TABLE `applications` ADD `email_intake_ref` text;--> statement-breakpoint
CREATE TABLE `email_verification_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`applicant_id` text NOT NULL,
	`email` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_verification_tokens_token_hash_unique` ON `email_verification_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `email_verification_tokens_applicant_idx` ON `email_verification_tokens` (`applicant_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `mock_email_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`applicant_id` text,
	`recipient_email` text NOT NULL,
	`subject` text NOT NULL,
	`verification_url` text,
	`token_preview` text,
	`status` text DEFAULT 'mock_delivered' NOT NULL,
	`cancelled_at` integer,
	`cancel_reason` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `mock_email_outbox_applicant_idx` ON `mock_email_outbox` (`applicant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `mock_email_outbox_kind_status_idx` ON `mock_email_outbox` (`kind`,`status`);--> statement-breakpoint
CREATE TABLE `applicant_consent_events` (
	`id` text PRIMARY KEY NOT NULL,
	`applicant_id` text NOT NULL,
	`decision` text NOT NULL,
	`privacy_notice_version` text NOT NULL,
	`decided_at` integer NOT NULL,
	`source` text NOT NULL,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `applicant_consent_events_applicant_idx` ON `applicant_consent_events` (`applicant_id`,`decided_at`);--> statement-breakpoint
CREATE TABLE `talent_pool_outreach_queue` (
	`id` text PRIMARY KEY NOT NULL,
	`applicant_id` text NOT NULL,
	`campaign_ref` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`consent_version_at_queue` text,
	`queued_at` integer NOT NULL,
	`cancelled_at` integer,
	`cancel_reason` text,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `talent_pool_outreach_applicant_status_idx` ON `talent_pool_outreach_queue` (`applicant_id`,`status`);--> statement-breakpoint
CREATE TABLE `careers_outbox_events` (
	`id` text PRIMARY KEY NOT NULL,
	`schema_version` text DEFAULT '1.0' NOT NULL,
	`source` text DEFAULT 'aces-careers' NOT NULL,
	`type` text NOT NULL,
	`applicant_id` text NOT NULL,
	`record_ids_json` text NOT NULL,
	`sequence` integer NOT NULL,
	`occurred_at` integer NOT NULL,
	`payload_json` text NOT NULL,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `careers_outbox_events_applicant_seq_idx` ON `careers_outbox_events` (`applicant_id`,`sequence`);--> statement-breakpoint
CREATE INDEX `careers_outbox_events_type_idx` ON `careers_outbox_events` (`type`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `resume_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`applicant_id` text NOT NULL,
	`resume_url` text NOT NULL,
	`resume_name` text NOT NULL,
	`sha256` text,
	`source` text DEFAULT 'profile_upload' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resume_versions_applicant_idx` ON `resume_versions` (`applicant_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `emailed_application_intakes` (
	`id` text PRIMARY KEY NOT NULL,
	`external_message_ref` text NOT NULL,
	`sender_email_normalized` text NOT NULL,
	`claimed_name` text NOT NULL,
	`claimed_phone` text DEFAULT '' NOT NULL,
	`job_id` text NOT NULL,
	`submitted_resume_ref` text NOT NULL,
	`submitted_resume_name` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`match_reason` text,
	`candidate_applicant_ids_json` text DEFAULT '[]' NOT NULL,
	`resolved_applicant_id` text,
	`resolved_application_id` text,
	`resolved_resume_version_id` text,
	`prepared_invitation_id` text,
	`reviewed_by_actor_id` text,
	`reviewed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`resolved_applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`resolved_application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`resolved_resume_version_id`) REFERENCES `resume_versions`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`reviewed_by_actor_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `emailed_application_intakes_external_message_ref_unique` ON `emailed_application_intakes` (`external_message_ref`);--> statement-breakpoint
CREATE INDEX `emailed_intakes_status_idx` ON `emailed_application_intakes` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `emailed_intakes_sender_idx` ON `emailed_application_intakes` (`sender_email_normalized`);--> statement-breakpoint
CREATE TABLE `intake_invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`emailed_intake_id` text,
	`target_email` text NOT NULL,
	`job_id` text,
	`token_hash` text NOT NULL,
	`intake_url` text NOT NULL,
	`status` text DEFAULT 'prepared' NOT NULL,
	`prepared_by_actor_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`emailed_intake_id`) REFERENCES `emailed_application_intakes`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`prepared_by_actor_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `intake_invitations_token_hash_unique` ON `intake_invitations` (`token_hash`);--> statement-breakpoint
CREATE INDEX `intake_invitations_email_idx` ON `intake_invitations` (`target_email`,`status`);--> statement-breakpoint
CREATE TABLE `recruiter_audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`record_id` text NOT NULL,
	`target_applicant_id` text,
	`outcome` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `recruiter_audit_log_actor_idx` ON `recruiter_audit_log` (`actor_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `recruiter_audit_log_record_idx` ON `recruiter_audit_log` (`record_id`);
