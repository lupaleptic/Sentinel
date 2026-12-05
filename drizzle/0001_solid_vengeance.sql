CREATE TABLE `observed_live_references` (
	`observer_id` text NOT NULL,
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`candle_open_time` integer NOT NULL,
	`recorded_at` integer NOT NULL,
	`price` real NOT NULL,
	PRIMARY KEY(`observer_id`, `symbol`, `interval`)
);
