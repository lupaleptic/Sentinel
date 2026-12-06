-- Generated in Drizzle journal order (schema carried over from v182). Apply to a NEW database only.
-- 0000_furry_black_bolt
CREATE TABLE `live_references` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`candle_open_time` integer NOT NULL,
	`recorded_at` integer NOT NULL,
	`price` real NOT NULL,
	PRIMARY KEY(`symbol`, `interval`)
);

-- 0001_solid_vengeance
CREATE TABLE `observed_live_references` (
	`observer_id` text NOT NULL,
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`candle_open_time` integer NOT NULL,
	`recorded_at` integer NOT NULL,
	`price` real NOT NULL,
	PRIMARY KEY(`observer_id`, `symbol`, `interval`)
);

-- 0002_aberrant_pixie
CREATE TABLE `price_history` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`checked_at` integer NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`symbol`, `interval`)
);

-- 0003_early_sasquatch
CREATE TABLE `trend_events` (
	`id` text PRIMARY KEY NOT NULL,
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`version` text NOT NULL,
	`confirmed_at` integer NOT NULL,
	`payload` text NOT NULL
);


CREATE INDEX `idx_trend_events_market_time` ON `trend_events` (`symbol`,`interval`,`version`,`confirmed_at`);

CREATE TABLE `trend_streams` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`version` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`symbol`, `interval`, `version`)
);

-- 0004_gray_sage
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


CREATE INDEX `idx_sentinel_audit_time` ON `sentinel_audit` (`created_at`);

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


CREATE TABLE `sentinel_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sentinel_state` (
	`id` text PRIMARY KEY NOT NULL,
	`live_version` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`owner_id` text
);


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


CREATE UNIQUE INDEX `sentinel_users_auth_id_unique` ON `sentinel_users` (`auth_id`);

CREATE UNIQUE INDEX `sentinel_users_email_unique` ON `sentinel_users` (`email`);

CREATE UNIQUE INDEX `sentinel_users_customer_id_unique` ON `sentinel_users` (`customer_id`);

CREATE UNIQUE INDEX `sentinel_users_subscription_id_unique` ON `sentinel_users` (`subscription_id`);

CREATE INDEX `idx_sentinel_users_status_role` ON `sentinel_users` (`status`,`role`);

CREATE TABLE `sentinel_billing_events` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`user_id` text,
	`created_at` integer NOT NULL,
	`amount_cents` integer DEFAULT 0 NOT NULL,
	`currency` text,
	`processed_at` integer NOT NULL
);


CREATE TABLE `sentinel_feed_health` (
	`symbol` text NOT NULL,
	`interval` text NOT NULL,
	`checked_at` integer NOT NULL,
	`success_at` integer,
	`status` text NOT NULL,
	`message` text NOT NULL,
	PRIMARY KEY(`symbol`, `interval`)
);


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

-- 0005_condemned_maverick
CREATE TABLE `sentinel_provider_health` (
	`provider` text PRIMARY KEY NOT NULL,
	`retry_at` integer DEFAULT 0 NOT NULL,
	`probe_until` integer DEFAULT 0 NOT NULL,
	`checked_at` integer DEFAULT 0 NOT NULL,
	`status` integer DEFAULT 0 NOT NULL,
	`detail` text DEFAULT '' NOT NULL
);

-- Current config only; requires an empty schema. Never use as an upsert.
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('BTCUSDT','Bitcoin','BTC','Crypto','active',0,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('ETHUSDT','Ethereum','ETH','Crypto','active',1,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('SOLUSDT','Solana','SOL','Crypto','active',2,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('BNBUSDT','BNB','BNB','Crypto','active',3,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('XRPUSDT','XRP','XRP','Crypto','active',4,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('DOGEUSDT','Dogecoin','DOGE','Crypto','active',5,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('ADAUSDT','Cardano','ADA','Crypto','active',6,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('AVAXUSDT','Avalanche','AVAX','Crypto','active',7,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('LINKUSDT','Chainlink','LINK','Crypto','active',8,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('SUIUSDT','Sui','SUI','Crypto','active',9,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('TRXUSDT','TRON','TRX','Crypto','active',10,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('DOTUSDT','Polkadot','DOT','Crypto','active',11,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('LTCUSDT','Litecoin','LTC','Crypto','active',12,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('BCHUSDT','Bitcoin Cash','BCH','Crypto','active',13,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('NEARUSDT','NEAR','NEAR','Crypto','active',14,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('APTUSDT','Aptos','APT','Crypto','active',15,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('PEPEUSDT','Pepe','PEPE','Crypto','active',16,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('ICPUSDT','Internet Computer','ICP','Crypto','active',17,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('UNIUSDT','Uniswap','UNI','Crypto','active',18,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('AAVEUSDT','Aave','AAVE','Crypto','active',19,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('TONUSDT','Toncoin','TON','Crypto','active',20,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('SHIBUSDT','Shiba Inu','SHIB','Crypto','active',21,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('FILUSDT','Filecoin','FIL','Crypto','active',22,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('ARBUSDT','Arbitrum','ARB','Crypto','active',23,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('DOGSUSDT','Dogs','DOGS','Crypto','active',24,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789100376375,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('SAGAUSDT','Saga','SAGA','Crypto','active',25,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1789135212956,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('THEUSDT','THENA','THE','Crypto','active',26,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1794309788651,1);
INSERT INTO "sentinel_markets" ("symbol","name","ticker","category","status","sort_order","timeframes","updated_at","revision") VALUES ('RIVERUSDT','River','RIVER','Crypto','active',27,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1796515200000,1);
INSERT INTO "sentinel_plans" ("id","price_cents","market_limit","timeframes","social","enabled","stripe_price_id","revision","updated_at") VALUES ('Plus',4900,20,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',0,1,NULL,1,1789100376375);
INSERT INTO "sentinel_plans" ("id","price_cents","market_limit","timeframes","social","enabled","stripe_price_id","revision","updated_at") VALUES ('Pro',7900,NULL,'["3d","1d","8h","4h","1h","30m","15m","5m","3m"]',1,1,NULL,1,1789100376375);
INSERT INTO "sentinel_plans" ("id","price_cents","market_limit","timeframes","social","enabled","stripe_price_id","revision","updated_at") VALUES ('Starter',1000,5,'["3d","1d","8h","4h","1h"]',0,1,NULL,1,1789100376375);
INSERT INTO "sentinel_strategies" ("id","name","parameters","status","created_by","created_at","published_at","preview_revision","preview_at","note","revision") VALUES ('sentinel-2026-12-ema-bb-macd-v1','Sentinel EMA · BB · MACD','{"emaLength":5,"bbLength":20,"macdFast":5,"macdSlow":24,"warmup":80}','default','system',1796428800000,0,NULL,NULL,'EMA 5 vs Bollinger middle (SMA 20) plus MACD line (EMA 5 - EMA 24) vs 0.',1);
INSERT INTO "sentinel_state" ("id","live_version","revision","owner_id") VALUES ('global','sentinel-2026-12-ema-bb-macd-v1',1,NULL);
