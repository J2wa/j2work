CREATE TABLE `calibration_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`applicant_id` text NOT NULL,
	`domain` text NOT NULL,
	`objective_score` integer NOT NULL,
	`max_score` integer NOT NULL,
	`answers_json` text NOT NULL,
	`rationale_text` text NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`reviewed_by` text,
	`reviewed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reviewed_by`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `calibration_attempts_applicant_idx` ON `calibration_attempts` (`applicant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `calibration_attempts_domain_status_idx` ON `calibration_attempts` (`domain`,`status`);--> statement-breakpoint
CREATE TABLE `specialist_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`applicant_id` text NOT NULL,
	`primary_domain` text NOT NULL,
	`quality_tier` text DEFAULT 'applicant' NOT NULL,
	`credential_type` text,
	`credential_verified` integer DEFAULT false NOT NULL,
	`nda_signed` integer DEFAULT false NOT NULL,
	`shift_availability` text DEFAULT 'manila_overnight' NOT NULL,
	`calibration_score` integer,
	`iaa_score` integer,
	`pod_ready` integer DEFAULT false NOT NULL,
	`reviewer_notes` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`applicant_id`) REFERENCES `applicants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialist_profiles_applicant_idx` ON `specialist_profiles` (`applicant_id`);--> statement-breakpoint
CREATE INDEX `specialist_profiles_domain_tier_idx` ON `specialist_profiles` (`primary_domain`,`quality_tier`);--> statement-breakpoint
CREATE INDEX `specialist_profiles_pod_ready_idx` ON `specialist_profiles` (`pod_ready`,`shift_availability`);