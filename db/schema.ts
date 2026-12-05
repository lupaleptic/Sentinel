import {
  integer,
  index,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const liveReferences = sqliteTable(
  "live_references",
  {
    symbol: text("symbol").notNull(),
    interval: text("interval").notNull(),
    candleOpenTime: integer("candle_open_time").notNull(),
    recordedAt: integer("recorded_at").notNull(),
    price: real("price").notNull(),
  },
  (table) => [primaryKey({ columns: [table.symbol, table.interval] })],
);

// Browser-observed prices belong to that visitor, never to the shared market feed.
export const observedLiveReferences = sqliteTable(
  "observed_live_references",
  {
    observerId: text("observer_id").notNull(),
    symbol: text("symbol").notNull(),
    interval: text("interval").notNull(),
    candleOpenTime: integer("candle_open_time").notNull(),
    recordedAt: integer("recorded_at").notNull(),
    price: real("price").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.observerId, table.symbol, table.interval] }),
  ],
);

// Server-fetched exchange history is shared; browser observations stay private.
export const priceHistory = sqliteTable(
  "price_history",
  {
    symbol: text("symbol").notNull(),
    interval: text("interval").notNull(),
    checkedAt: integer("checked_at").notNull(),
    payload: text("payload").notNull(),
  },
  (table) => [primaryKey({ columns: [table.symbol, table.interval] })],
);

export const trendStreams = sqliteTable('trend_streams', {
  symbol: text('symbol').notNull(), interval: text('interval').notNull(),
  version: text('version').notNull(), revision: integer('revision').notNull().default(0),
  payload: text('payload').notNull(),
}, table => [primaryKey({ columns: [table.symbol, table.interval, table.version] })]);

export const trendEvents = sqliteTable('trend_events', {
  id: text('id').primaryKey(), symbol: text('symbol').notNull(), interval: text('interval').notNull(),
  version: text('version').notNull(), confirmedAt: integer('confirmed_at').notNull(), payload: text('payload').notNull(),
}, table => [index('idx_trend_events_market_time').on(table.symbol, table.interval, table.version, table.confirmedAt)]);

export const adminMarkets = sqliteTable('sentinel_markets', {
  symbol:text('symbol').primaryKey(), name:text('name').notNull(), ticker:text('ticker').notNull(),
  category:text('category').notNull().default('Crypto'), status:text('status').notNull().default('active'),
  sortOrder:integer('sort_order').notNull().default(0), timeframes:text('timeframes').notNull(),
  updatedAt:integer('updated_at').notNull(), revision:integer('revision').notNull().default(1),
});
export const adminPlans = sqliteTable('sentinel_plans', {
  id:text('id').primaryKey(), priceCents:integer('price_cents').notNull(), marketLimit:integer('market_limit'),
  timeframes:text('timeframes').notNull(), social:integer('social').notNull().default(0),
  enabled:integer('enabled').notNull().default(1), stripePriceId:text('stripe_price_id'),
  revision:integer('revision').notNull().default(1), updatedAt:integer('updated_at').notNull(),
});
export const adminUsers = sqliteTable('sentinel_users', {
  id:text('id').primaryKey(), authId:text('auth_id').unique(), email:text('email').notNull().unique(),
  name:text('name').notNull(), role:text('role').notNull().default('user'), status:text('status').notNull().default('active'),
  createdAt:integer('created_at').notNull(), lastSeen:integer('last_seen'), trialUntil:integer('trial_until'),
  grantPlan:text('grant_plan'), grantUntil:integer('grant_until'), grantReason:text('grant_reason'),
  billingPlan:text('billing_plan'), billingStatus:text('billing_status').notNull().default('none'),
  periodEnd:integer('period_end'), cancelAtEnd:integer('cancel_at_end').notNull().default(0),
  customerId:text('customer_id').unique(), subscriptionId:text('subscription_id').unique(),
  billingEventAt:integer('billing_event_at').notNull().default(0), revision:integer('revision').notNull().default(1),
},t=>[index('idx_sentinel_users_status_role').on(t.status,t.role)]);
export const strategies = sqliteTable('sentinel_strategies', {
  id:text('id').primaryKey(), name:text('name').notNull(), parameters:text('parameters').notNull(),
  status:text('status').notNull(), createdBy:text('created_by').notNull(), createdAt:integer('created_at').notNull(),
  publishedAt:integer('published_at'), previewRevision:integer('preview_revision'), previewAt:integer('preview_at'), note:text('note').notNull().default(''), revision:integer('revision').notNull().default(1),
});
export const adminState = sqliteTable('sentinel_state', {
  id:text('id').primaryKey(), liveVersion:text('live_version').notNull(), revision:integer('revision').notNull().default(1),ownerId:text('owner_id'),
});
export const adminAudit = sqliteTable('sentinel_audit', {
  id:text('id').primaryKey(), actorId:text('actor_id').notNull(), actorEmail:text('actor_email').notNull(),
  action:text('action').notNull(), target:text('target').notNull(), before:text('before_json'), after:text('after_json'),
  createdAt:integer('created_at').notNull(),
},t=>[index('idx_sentinel_audit_time').on(t.createdAt)]);
export const feedHealth = sqliteTable('sentinel_feed_health', {
  symbol:text('symbol').notNull(), interval:text('interval').notNull(), checkedAt:integer('checked_at').notNull(),
  successAt:integer('success_at'), status:text('status').notNull(), message:text('message').notNull(),
},t=>[primaryKey({columns:[t.symbol,t.interval]})]);
export const billingEvents = sqliteTable('sentinel_billing_events', {
  id:text('id').primaryKey(), type:text('type').notNull(), userId:text('user_id'), createdAt:integer('created_at').notNull(),
  amountCents:integer('amount_cents').notNull().default(0), currency:text('currency'), processedAt:integer('processed_at').notNull(),
});

export const providerHealth = sqliteTable('sentinel_provider_health', {
  provider: text('provider').primaryKey(),
  retryAt: integer('retry_at').notNull().default(0),
  probeUntil: integer('probe_until').notNull().default(0),
  checkedAt: integer('checked_at').notNull().default(0),
  status: integer('status').notNull().default(0),
  detail: text('detail').notNull().default(''),
});
