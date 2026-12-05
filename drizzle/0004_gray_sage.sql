CREATE TABLE `sentinel_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`actor_email` text NOT NULL,
	`action` text NOT NULL,
	`target` text NOT NULL,
	`before_json` text,
	`after_json` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_sentinel_audit_time` ON `sentinel_audit` (`created_at`);--> statement-breakpoint
CREATE TABLE `sentinel_markets` (
	`symbol` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`ticker` text NOT NULL,
	`category` text DEFAULT 'Crypto' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`timeframes` text NOT NULL,
	`updated_at` integer NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sentinel_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`price_cents` integer NOT NULL,
	`market_limit` integer,
	`timeframes` text NOT NULL,
	`social` integer DEFAULT 0 NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`stripe_price_id` text,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sentinel_state` (
	`id` text PRIMARY KEY NOT NULL,
	`live_version` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`owner_id` text
);
--> statement-breakpoint
CREATE TABLE `sentinel_users` (
	`id` text PRIMARY KEY NOT NULL,
	`auth_id` text,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text DEFAULT 'user' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`last_seen` integer,
	`trial_until` integer,
	`grant_plan` text,
	`grant_until` integer,
	`grant_reason` text,
	`billing_plan` text,
	`billing_status` text DEFAULT 'none' NOT NULL,
	`period_end` integer,
	`cancel_at_end` integer DEFAULT 0 NOT NULL,
	`customer_id` text,
	`subscription_id` text,
	`billing_event_at` integer DEFAULT 0 NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sentinel_users_auth_id_unique` ON `sentinel_users` (`auth_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `sentinel_users_email_unique` ON `sentinel_users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `sentinel_users_customer_id_unique` ON `sentinel_users` (`customer_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `sentinel_users_subscription_id_unique` ON `sentinel_users` (`subscription_id`);--> statement-breakpoint
CREATE INDEX `idx_sentinel_users_status_role` ON `sentinel_users` (`status`,`role`);--> statement-breakpoint
CREATE TABLE `sentinel_billing_events` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`user_id` text,
	`created_at` integer NOT NULL,
	`amount_cents` integer DEFAULT 0 NOT NULL,
	`currency` text,
	`processed_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sentinel_feed_health` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`checked_at` integer NOT NULL,
	`success_at` integer,
	`status` text NOT NULL,
	`message` text NOT NULL,
	PRIMARY KEY(`symbol`, `interval`)
);
--> statement-breakpoint
CREATE TABLE `sentinel_strategies` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`parameters` text NOT NULL,
	`status` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`published_at` integer,
	`preview_revision` integer,
	`preview_at` integer,
	`note` text DEFAULT '' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL
);
