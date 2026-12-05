CREATE TABLE `price_history` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`checked_at` integer NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`symbol`, `interval`)
);
