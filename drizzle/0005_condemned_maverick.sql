CREATE TABLE `sentinel_provider_health` (
	`provider` text PRIMARY KEY NOT NULL,
	`retry_at` integer DEFAULT 0 NOT NULL,
	`probe_until` integer DEFAULT 0 NOT NULL,
	`checked_at` integer DEFAULT 0 NOT NULL,
	`status` integer DEFAULT 0 NOT NULL,
	`detail` text DEFAULT '' NOT NULL
);
