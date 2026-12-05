CREATE TABLE `live_references` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`candle_open_time` integer NOT NULL,
	`recorded_at` integer NOT NULL,
	`price` real NOT NULL,
	PRIMARY KEY(`symbol`, `interval`)
);
