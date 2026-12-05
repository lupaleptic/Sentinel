import { storageKey, STORED_SOURCE } from '../db/feed-identity.ts';
import { futuresBody } from './futures-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performancePeriods } from '../lib/performance-periods.ts';
import { TREND_VERSION } from '../lib/trend-engine.ts';
import { MARKET_SOURCE, MARKET_REST } from '../lib/market-source.ts';

const sqlite = new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../drizzle/0000_furry_black_bolt.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../drizzle/0001_solid_vengeance.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../drizzle/0002_aberrant_pixie.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../drizzle/0003_early_sasquatch.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../drizzle/0004_gray_sage.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../drizzle/0005_condemned_maverick.sql', import.meta.url), 'utf8'));
let failUpdate = false;
const d1 = {
  prepare(sql) { return { sql, args: [],
    bind(...args) { this.args = args; return this; },
    async run() { return sqlite.prepare(sql).run(...this.args); },
    async first() { return sqlite.prepare(sql).get(...this.args) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...this.args) }; },
  }; },
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const result = statements.map(s => {
        if (failUpdate && s.sql.startsWith('UPDATE trend_streams')) throw new Error('Storage unavailable');
        const query = sqlite.prepare(s.sql);
        return query.columns().length ? { results: query.all(...s.args) } : query.run(...s.args);
      });
      sqlite.exec('COMMIT'); return result;
    } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  },
};
globalThis.__trendStorageDb = d1;
const root = new URL('../', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './binding') return { url: 'data:text/javascript,export async function getRawDb() { return globalThis.__trendStorageDb; }', shortCircuit: true };
    if (specifier.startsWith('.') && context.parentURL?.startsWith(root)) {
      const url = new URL(specifier, context.parentURL);
      if (existsSync(fileURLToPath(url) + '.ts')) return next(pathToFileURL(fileURLToPath(url) + '.ts').href, context);
    }
    return next(specifier, context);
  },
});
const { loadTrend } = await import('../db/trends.ts');
// A separately loaded module has its own in-memory dedupe, as another Worker isolate does.
const { loadTrend: otherIsolate } = await import('../db/trends.ts?isolate=other');
const { recordFeedHealth, marketRow } = await import('../db/admin-store.ts');
const minute = 300000;
let now = 1789000020000;
let providerCalls = 0;
function provider(input) {
  providerCalls++;
  const url = new URL(input), duration = url.searchParams.get('interval') === 'Min60' ? 3600000 : minute;
  assert.equal(url.origin, MARKET_REST);
  assert.match(url.pathname, /^\/api\/v1\/contract\/kline\/[A-Z0-9]+_USDT$/);
  assert.ok(['Min5', 'Min60'].includes(url.searchParams.get('interval')));
  const from = Number(url.searchParams.get('start')) * 1000;
  const end = Number(url.searchParams.get('end')) * 1000;
  const rows = [];
  for (let time = from; time <= end && rows.length < 2000; time += duration) {
    const close = 200 + 20 * Math.sin(time / duration / 5);
    rows.push([time, String(close), String(close + 1), String(close - 1), String(close), '1', time + duration, String(close)]);
  }
  return Promise.resolve(Response.json(futuresBody(rows)));
}
function persisted(symbol, interval = '5m') {
  return sqlite.prepare('SELECT revision, payload FROM trend_streams WHERE symbol = ? AND interval = ? AND version = ?').get(symbol, interval, storageKey(TREND_VERSION));
}

test('shared recovery is deterministic, cached by completed interval and isolated by market and timeframe', async t => {
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', provider);
  const first = await loadTrend('BTCUSDT', '5m');
  assert.equal(first.marketSource, MARKET_SOURCE);
  assert.equal(JSON.parse(persisted('BTCUSDT').payload).marketSource, STORED_SOURCE);
  assert.equal(first.through, Math.floor(now / minute) * minute);
  assert.equal(performancePeriods(first.events).length, 30);
  assert.ok(first.events.every(e => e.version === TREND_VERSION));
  assert.ok(first.events.some(e => e.source === 'recovered'));
  const calls = providerCalls;
  assert.deepEqual(await otherIsolate('BTCUSDT', '5m'), first);
  assert.equal(providerCalls, calls, 'other visitors reuse the same saved closed-candle reading');
  const revision = persisted('BTCUSDT').revision;
  now += 180 * minute;
  const recovered = await loadTrend('BTCUSDT', '5m');
  assert.equal(recovered.through, Math.floor(now / minute) * minute);
  assert.equal(recovered.memory.count, first.memory.count + 180);
  assert.equal(persisted('BTCUSDT').revision, revision + 1);
  assert.ok(recovered.events.every(e => e.confirmedAt <= recovered.through));
  const other = await loadTrend('ETHUSDT', '1h');
  assert.equal(other.symbol, 'ETHUSDT');
  assert.equal(other.interval, '1h');
  assert.ok(other.events.every(e => e.symbol === 'ETHUSDT' && e.interval === '1h'));
});

test('parallel isolates publish one canonical checkpoint and no duplicate events', async t => {
  t.mock.method(Date, 'now', () => now);
  let initialCalls = 0, release;
  const barrier = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    if (url.searchParams.get('symbol') === 'DOGSUSDT' && ++initialCalls <= 2) {
      if (initialCalls === 2) release();
      await barrier;
    }
    return provider(input);
  });
  const [a, b] = await Promise.all([loadTrend('DOGSUSDT', '5m'), otherIsolate('DOGSUSDT', '5m')]);
  assert.deepEqual(a, b);
  assert.equal(persisted('DOGSUSDT').revision, 1);
  const count = sqlite.prepare("SELECT COUNT(*) AS n, COUNT(DISTINCT id) AS distinct_n FROM trend_events WHERE symbol = 'DOGSUSDT'").get();
  assert.equal(count.n, count.distinct_n);
  assert.ok(count.n > 30);
});

test('failed event/checkpoint transaction rolls back fully and a retry recovers without duplicates', async t => {
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', provider);
  await loadTrend('BNBUSDT', '5m');
  const before = persisted('BNBUSDT');
  const events = sqlite.prepare("SELECT COUNT(*) AS n FROM trend_events WHERE symbol = 'BNBUSDT'").get().n;
  now += 100 * minute;
  failUpdate = true;
  await assert.rejects(loadTrend('BNBUSDT', '5m'), /Storage unavailable/);
  assert.deepEqual(persisted('BNBUSDT'), before);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM trend_events WHERE symbol = 'BNBUSDT'").get().n, events);
  failUpdate = false;
  const recovered = await loadTrend('BNBUSDT', '5m');
  assert.equal(recovered.through, Math.floor(now / minute) * minute);
  assert.ok(sqlite.prepare("SELECT COUNT(*) AS n FROM trend_events WHERE symbol = 'BNBUSDT'").get().n > events);
});

test('provider errors leave the saved record untouched and failed requests can retry', async t => {
  t.mock.method(Date, 'now', () => now);
  const before = persisted('BTCUSDT');
  t.mock.method(globalThis, 'fetch', async () => new Response('Unavailable', { status: 503 }));
  await assert.rejects(loadTrend('BTCUSDT', '5m'));
  assert.deepEqual(persisted('BTCUSDT'), before);
  t.mock.method(globalThis, 'fetch', provider);
  assert.equal((await loadTrend('BTCUSDT', '5m')).through, Math.floor(now / minute) * minute);
});

test('neutral closes the shared period and reloads preserve its fixed result', async t => {
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', provider);
  let result = await loadTrend('SOLUSDT', '5m');
  for (let i = 0; i < 80 && !result.memory.activeEvent; i++) {
    now += minute;
    result = await loadTrend('SOLUSDT', '5m');
  }
  const start = structuredClone(result.memory.activeEvent);
  assert.ok(start);
  for (let i = 0; i < 80 && result.memory.state !== 'NO CONFIRMED TREND'; i++) {
    now += minute;
    result = await loadTrend('SOLUSDT', '5m');
  }
  assert.equal(result.memory.state, 'NO CONFIRMED TREND');
  assert.equal(result.memory.activeEvent, null);
  assert.deepEqual(await otherIsolate('SOLUSDT', '5m'), result);
  const period = performancePeriods(result.events).find(p => p.start.id === start.id);
  assert.ok(period.end);
  const ending = structuredClone(period.end);
  assert.equal(ending.state, 'NO CONFIRMED TREND');
  assert.equal(ending.endedPercentage, (ending.price - start.price) / start.price * 100);
  assert.ok(performancePeriods(result.events).every(p => p.end), 'neutral leaves no ongoing period');
  for (let i = 0; i < 80 && !result.memory.activeEvent; i++) {
    now += minute;
    result = await loadTrend('SOLUSDT', '5m');
    assert.deepEqual(performancePeriods(result.events).find(p => p.start.id === start.id).end, ending);
  }
  const next = result.memory.activeEvent;
  assert.notEqual(next.id, start.id);
  assert.equal(next.endedEventId, null);
  assert.ok(next.confirmedAt > ending.confirmedAt);
  assert.deepEqual(await otherIsolate('SOLUSDT', '5m'), result);
});

test('old continuous-period checkpoints remain separate from rebuilt neutral-ending history', async t => {
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', provider);
  const oldPayload = JSON.stringify({ memory: { version: 'sentinel-2026-09-v4', state: 'NO CONFIRMED TREND', activeEvent: { id: 'old-continuous' } } });
  sqlite.prepare('INSERT INTO trend_streams (symbol, interval, version, revision, payload) VALUES (?, ?, ?, ?, ?)')
    .run('ADAUSDT', '5m', 'sentinel-2026-09-v4', 1, oldPayload);
  const result = await loadTrend('ADAUSDT', '5m');
  assert.equal(result.version, TREND_VERSION);
  assert.ok(result.events.every(event => event.version === TREND_VERSION));
  assert.equal(sqlite.prepare('SELECT payload FROM trend_streams WHERE symbol = ? AND version = ?').get('ADAUSDT', 'sentinel-2026-09-v4').payload, oldPayload);
});

test('MEXC preserves same-strategy Binance records and rejects wrong-source checkpoints', async t => {
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', provider);
  const legacy = JSON.stringify({ memory: { version: TREND_VERSION }, originalProvider: 'Binance' });
  const insert = sqlite.prepare('INSERT INTO trend_streams (symbol, interval, version, revision, payload) VALUES (?, ?, ?, ?, ?)');
  for (const version of [TREND_VERSION, `binance-usdm-perpetual-v1:${TREND_VERSION}`, `mexc-spot-v1:${TREND_VERSION}`])
    insert.run('SAGAUSDT', '5m', version, 7, legacy);
  const result = await loadTrend('SAGAUSDT', '5m');
  assert.equal(result.marketSource, MARKET_SOURCE);
  assert.equal(result.version, TREND_VERSION);
  assert.equal(result.symbol, 'SAGAUSDT');
  const event = result.events[0];
  assert.ok(event);
  assert.ok(sqlite.prepare('SELECT id FROM trend_events WHERE id=?').get(storageKey(event.id)));
  sqlite.prepare('INSERT INTO trend_events (id,symbol,interval,version,confirmed_at,payload) VALUES (?,?,?,?,?,?)')
    .run(event.id, 'SAGAUSDT', '5m', TREND_VERSION, event.confirmedAt, '{"legacyEvent":true}');
  assert.deepEqual(await otherIsolate('SAGAUSDT', '5m'), result);
  for (const version of [TREND_VERSION, `binance-usdm-perpetual-v1:${TREND_VERSION}`, `mexc-spot-v1:${TREND_VERSION}`])
    assert.equal(sqlite.prepare('SELECT payload FROM trend_streams WHERE symbol=? AND version=?').get('SAGAUSDT', version).payload, legacy);
  const wrongSource = JSON.stringify({ marketSource: 'binance-spot-v1', memory: { version: TREND_VERSION } });
  insert.run('NEARUSDT', '5m', storageKey(TREND_VERSION), 0, wrongSource);
  await assert.rejects(loadTrend('NEARUSDT', '5m'), /Market source checkpoint mismatch/);
  assert.equal(persisted('NEARUSDT').payload, wrongSource);
});

test('feed health and market rows keep logical market identities', async t => {
  t.mock.method(Date, 'now', () => now);
  const symbol = 'XRPUSDT', interval = '5m';
  sqlite.prepare('INSERT INTO sentinel_feed_health VALUES (?,?,?,?,?,?)').run(symbol, interval, now, null, 'error', 'Legacy provider');
  await recordFeedHealth(symbol, interval, true);
  assert.equal(sqlite.prepare('SELECT status FROM sentinel_feed_health WHERE symbol=?').get(symbol).status, 'error');
  assert.equal(sqlite.prepare('SELECT status FROM sentinel_feed_health WHERE symbol=?').get(storageKey(symbol)).status, 'healthy');
  const ton = marketRow({ symbol: 'TONUSDT', ticker: 'TON', name: 'Toncoin', timeframes: '["1h"]' });
  assert.equal(ton.name, 'Gram (formerly TON)');
  assert.equal(ton.ticker, 'TON');
  assert.equal(ton.symbol, 'TONUSDT');
});

test.after(() => { hooks.deregister(); sqlite.close(); delete globalThis.__trendStorageDb; });
