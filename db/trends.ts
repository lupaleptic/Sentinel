import { storageKey, STORED_SOURCE } from './feed-identity';
import {publishedStrategy} from './admin-store';
import {DEFAULT_VERSION, validateParameters, type StrategyConfig} from '../lib/strategy-config';
import { getRawDb } from './binding';
import { INTERVAL_MS, type Timeframe } from '../lib/config';
import { createTrendMemory, TREND_VERSION, type TrendMemory, type TrendEvent, type TrendResult } from '../lib/trend-engine';
import { recoverTrendHistory } from '../lib/trend-recovery';
import { performanceHistoryEvents } from '../lib/performance-periods';
import { fetchFuturesMarket } from './market-feed';
import { MARKET_SOURCE } from '../lib/market-source';

type Checkpoint = { marketSource: string; memory: TrendMemory; coverageFrom: number; observedAt: number };
type Row = { revision: number; payload: string };
const active = new Map<string, Promise<TrendResult>>();
export const SELECT_STREAM = 'SELECT revision, payload FROM trend_streams WHERE symbol = ? AND interval = ? AND version = ?';

export async function loadTrend(symbol: string, interval: Timeframe, selected?: StrategyConfig): Promise<TrendResult> {
  const config = selected ?? await publishedStrategy();
  const key = storageKey(`${config.version}:${symbol}:${interval}`);
  const pending = active.get(key);
  if (pending) return pending;
  const job = load(symbol, interval, config).finally(() => active.delete(key));
  active.set(key, job);
  return job;
}

async function load(symbol: string, interval: Timeframe, config: StrategyConfig): Promise<TrendResult> {
  const db = await getRawDb();
  // Separate provider records without changing immutable strategy identities.
  const params = [symbol, interval, storageKey(config.version)] as const;
  await db.prepare(`INSERT INTO trend_streams (symbol, interval, version, revision, payload)
    VALUES (?, ?, ?, 0, ?) ON CONFLICT DO NOTHING`).bind(...params,
      JSON.stringify({ marketSource: STORED_SOURCE, memory: createTrendMemory(config), coverageFrom: 0, observedAt: 0 })).run();
  let row = await db.prepare(SELECT_STREAM).bind(...params).first<Row>();
  if (!row) throw new Error('Trend storage unavailable');
  let saved = JSON.parse(row.payload) as Checkpoint;
  if(saved.marketSource !== STORED_SOURCE) throw new Error('Market source checkpoint mismatch');
  if(saved.memory.version !== config.version) throw new Error("Strategy checkpoint mismatch");
  if(!saved.memory.config && config.version===DEFAULT_VERSION)saved.memory.config=config;
  if(!saved.memory.config || saved.memory.config.version!==config.version || saved.memory.config.publishedAt!==config.publishedAt || JSON.stringify(validateParameters(saved.memory.config.parameters))!==JSON.stringify(validateParameters(config.parameters)))throw new Error('Strategy checkpoint configuration mismatch');
  const now = Date.now(), duration = INTERVAL_MS[interval], boundary = Math.floor(now / duration) * duration;
  if (!saved.memory.last || saved.memory.last.closeTime + 1 < boundary) {
    const { memory, events, coverageFrom, observedAt } = await recoverTrendHistory(saved.memory, symbol, interval, now, saved.coverageFrom, fetchFuturesMarket);
    const next: Checkpoint = { marketSource: STORED_SOURCE, memory, coverageFrom, observedAt };
    // The event inserts and checkpoint advance share one transaction and one
    // compare-and-swap guard. Competing requests cannot publish divergent seeds
    // or overwrite an event with a later reconstruction.
    await db.batch([
      db.prepare(`INSERT INTO trend_events (id, symbol, interval, version, confirmed_at, payload)
        SELECT ? || json_extract(value, '$.id'), ?, ?, ?, json_extract(value, '$.confirmedAt'), value
        FROM json_each(?) WHERE EXISTS (SELECT 1 FROM trend_streams
          WHERE symbol = ? AND interval = ? AND version = ? AND revision = ?)
        ON CONFLICT(id) DO NOTHING`).bind(storageKey(''), ...params, JSON.stringify(events), ...params, row.revision),
      db.prepare(`UPDATE trend_streams SET revision = revision + 1, payload = ?
        WHERE symbol = ? AND interval = ? AND version = ? AND revision = ?`)
        .bind(JSON.stringify(next), ...params, row.revision),
    ]);
    row = await db.prepare(SELECT_STREAM).bind(...params).first<Row>();
    if (!row) throw new Error('Trend storage unavailable');
    saved = JSON.parse(row.payload) as Checkpoint;
    if(saved.marketSource !== STORED_SOURCE) throw new Error('Market source checkpoint mismatch');
  }
  const history = await db.prepare(`SELECT payload FROM trend_events
    WHERE symbol = ? AND interval = ? AND version = ? AND confirmed_at <= ?
      AND (json_extract(payload, '$.startsPerformance') = 1 OR json_extract(payload, '$.endedEventId') IS NOT NULL)
    ORDER BY confirmed_at DESC LIMIT 60`)
    .bind(...params, saved.memory.last ? saved.memory.last.closeTime + 1 : 0).all<{ payload: string }>();
  return { marketSource: MARKET_SOURCE, version: config.version, symbol, interval, origin: 'shared', memory: saved.memory,
    through: saved.memory.last ? saved.memory.last.closeTime + 1 : 0,
    observedAt: saved.observedAt, coverageFrom: saved.coverageFrom,
    events: performanceHistoryEvents(history.results.map(row => JSON.parse(row.payload) as TrendEvent), 30, config.version) };
}
