ALTER TABLE `jobs` ADD `hourly_rate_php_max_cents` integer;--> statement-breakpoint
ALTER TABLE `jobs` ADD `hourly_rate_usd_max_cents` integer;--> statement-breakpoint
ALTER TABLE `jobs` ADD `is_urgent` integer DEFAULT false NOT NULL;