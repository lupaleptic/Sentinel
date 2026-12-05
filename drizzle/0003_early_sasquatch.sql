CREATE TABLE `trend_events` (
	`id` text PRIMARY KEY NOT NULL,
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`version` text NOT NULL,
	`confirmed_at` integer NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_trend_events_market_time` ON `trend_events` (`symbol`,`interval`,`version`,`confirmed_at`);--> statement-breakpoint
CREATE TABLE `trend_streams` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`version` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`symbol`, `interval`, `version`)
);
