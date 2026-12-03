CREATE TABLE `applicant_email_history` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`status` text NOT NULL,
	`subject` text NOT NULL,
	`payload_hash` text NOT NULL,
	`started_at` integer NOT NULL,
	`sent_at` integer,
	`provider_id` text,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `applicant_email_history_application_idx` ON `applicant_email_history` (`application_id`,`sent_at`);