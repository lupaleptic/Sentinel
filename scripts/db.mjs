// Local database helper. `init` creates .data/sentinel.sqlite (or SENTINEL_DB_PATH)
// from sql/fresh-install.sql exactly once; `verify` checks schema + exported config.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const file = path.resolve(root, process.env.SENTINEL_DB_PATH || '.data/sentinel.sqlite');
const cmd = process.argv[2];
const TABLES = ['live_references', 'observed_live_references', 'price_history', 'sentinel_audit', 'sentinel_billing_events', 'sentinel_feed_health', 'sentinel_markets', 'sentinel_plans', 'sentinel_provider_health', 'sentinel_state', 'sentinel_strategies', 'sentinel_users', 'trend_events', 'trend_streams'];

function open() { mkdirSync(path.dirname(file), { recursive: true }); return new DatabaseSync(file); }

if (cmd === 'init') {
  const db = open();
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='sentinel_state'").get()) { console.log(`Already initialised: ${file} (not re-seeding)`); process.exit(0); }
  db.exec('BEGIN'); db.exec(readFileSync(path.join(root, 'sql/fresh-install.sql'), 'utf8')); db.exec('COMMIT');
  console.log(`Initialised ${file}`);
} else if (cmd === 'verify') {
  if (!existsSync(file)) { console.error(`No database at ${file}. Run npm run db:init.`); process.exit(1); }
  const db = open();
  const names = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((r) => r.name);
  const missing = TABLES.filter((t) => !names.includes(t));
  if (missing.length) { console.error(`Missing tables: ${missing.join(', ')}`); process.exit(1); }
  const cfg = JSON.parse(readFileSync(path.join(root, 'reference/config/config.json'), 'utf8'));
  const markets = db.prepare('SELECT symbol FROM sentinel_markets ORDER BY sort_order,symbol').all().map((r) => r.symbol);
  const expected = [...cfg.sentinel_markets].sort((a, b) => a.sort_order - b.sort_order || a.symbol.localeCompare(b.symbol)).map((m) => m.symbol);
  const live = db.prepare("SELECT live_version FROM sentinel_state WHERE id='global'").get()?.live_version;
  const plans = db.prepare('SELECT id FROM sentinel_plans ORDER BY id').all().map((r) => r.id).join(',');
  const ok = JSON.stringify(markets) === JSON.stringify(expected) && live === 'sentinel-2026-12-ema-bb-macd-v1' && plans === 'Plus,Pro,Starter';
  console.log(`${ok ? 'OK' : 'MISMATCH'}: ${names.length} tables; ${markets.length} markets (${markets.includes('SAGAUSDT') && markets.includes('THEUSDT') ? 'SAGA+THE present' : 'SAGA/THE missing'}); plans ${plans}; live ${live}`);
  process.exit(ok ? 0 : 1);
} else {
  console.error('Usage: node scripts/db.mjs init|verify'); process.exit(2);
}
