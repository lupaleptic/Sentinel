import {DEFAULT_STRATEGY, DEFAULT_VERSION, type StrategyConfig} from './strategy-config.ts';
import { INTERVAL_MS, type Timeframe } from './config.ts';
import type { Candle } from './market-data.ts';
import { advanceClosed, createTrendMemory, NEUTRAL, TREND_VERSION, type TrendMemory, type TrendResult } from './trend-engine.ts';
import { performanceHistoryEvents } from './performance-periods.ts';
import { fetchClosedCandles } from './trend-history.ts';
import { MARKET_SOURCE } from './market-source.ts';
import { fetchMexcKlines } from './mexc-feed.ts';

export function trendHistoryStart(memory: TrendMemory, interval: Timeframe, now: number) {
  const duration = INTERVAL_MS[interval];
  const boundary = Math.floor(now / duration) * duration;
  const historyBars = 400 + Math.max(400, Math.ceil(48 * 3600000 / duration));
  return memory.last ? memory.last.openTime + duration : Math.max(0, boundary - historyBars * duration);
}

// Both recovery paths use the same completed-candle rules and warmup. Work on a
// copy so a failed or unfinished recovery cannot mutate a published reading.
export function replayTrendCandles(previous: TrendMemory, candles: Candle[], symbol: string,
  interval: Timeframe, observedAt: number, coverageFrom = 0, fromListingStart = false) {
  const memory = structuredClone(previous);
  const initial = !memory.last;
  const minimum = previous.config?.parameters.warmup ?? 80;
  const warmup = initial ? fromListingStart ? minimum - 1 : Math.max(minimum, Math.min(400, candles.length - 400)) : 0;
  const events = [];
  for (let i = 0; i < candles.length; i++) {
    if (initial && i === warmup) coverageFrom = candles[i].openTime;
    const event = advanceClosed(memory, candles[i], symbol, interval, observedAt, (!initial || i >= warmup) && candles[i].closeTime + 1 >= (memory.config?.publishedAt ?? 0));
    if (event) events.push(event);
  }
  if (!memory.snapshot?.ready || !memory.last) throw new Error('More market history is needed');
  return { memory, events, coverageFrom: Math.max(coverageFrom || memory.last.closeTime + 1, memory.config?.publishedAt ?? 0), observedAt };
}

// Extend only an unanchored initial reading. Prepending bounded older chunks
// keeps the current candles in the replay and avoids inventing a late start.
export async function recoverTrendHistory(previous: TrendMemory, symbol: string, interval: Timeframe,
  now: number, coverageFrom = 0, fetcher: typeof fetch = fetchMexcKlines) {
  const initial = !previous.last, duration = INTERVAL_MS[interval];
  let from = trendHistoryStart(previous, interval, now);
  let candles = await fetchClosedCandles(symbol, interval, from, now, initial, fetcher);
  let listingStart = initial && (from === 0 || (candles[0]?.openTime ?? from) > from);
  let recovered = replayTrendCandles(previous, candles, symbol, interval, Date.now(), coverageFrom, listingStart);
  for (let attempt = 0; initial && !(previous.config?.publishedAt) && recovered.memory.state !== NEUTRAL && !recovered.memory.activeEvent && !listingStart && attempt < 3; attempt++) {
    const earliest = candles[0].openTime;
    from = Math.max(0, earliest - 4000 * duration);
    if (from === earliest) break;
    const older = await fetchClosedCandles(symbol, interval, from, earliest, true, fetcher);
    if (!older.length) {
      // The provider has no candles before this exact boundary: the retained
      // candles cover the listing from its beginning, including the first trend.
      recovered = replayTrendCandles(createTrendMemory(previous.config), candles, symbol, interval, Date.now(), 0, true);
      break;
    }
    if (older.at(-1)!.closeTime + 1 !== earliest) throw new Error('Incomplete earlier market history');
    candles = [...older, ...candles];
    listingStart = from === 0 || older[0].openTime > from;
    recovered = replayTrendCandles(createTrendMemory(previous.config), candles, symbol, interval, Date.now(), 0, listingStart);
  }
  return recovered;
}

// Isolated recovery utility. Production readings use the authorized shared
// history; these results are never written to shared storage or labelled shared.
export async function recoverDirectTrend(symbol: string, interval: Timeframe, now: number,
  previous?: TrendResult, fetcher: typeof fetch = fetchMexcKlines, config: StrategyConfig = DEFAULT_STRATEGY): Promise<TrendResult> {
  if (previous && (previous.marketSource !== MARKET_SOURCE || previous.version !== config.version || previous.memory.version !== config.version ||
    previous.symbol !== symbol || previous.interval !== interval || (config.version!==DEFAULT_VERSION && (!previous.memory.config || previous.memory.config.version!==config.version || previous.memory.config.publishedAt!==config.publishedAt || JSON.stringify(previous.memory.config.parameters)!==JSON.stringify(config.parameters))))) previous = undefined;
  const memory = previous?.memory ?? createTrendMemory(config);
  const recovered = await recoverTrendHistory(memory, symbol, interval, now, previous?.coverageFrom, fetcher);
  for (const event of recovered.events) event.source = 'recovered';
  if (recovered.memory.activeEvent) recovered.memory.activeEvent.source = 'recovered';
  const events = [...recovered.events.reverse(), ...(previous?.events ?? [])];
  return { ...recovered, marketSource: MARKET_SOURCE, version: config.version, symbol, interval, origin: 'direct',
    through: recovered.memory.last!.closeTime + 1, events: performanceHistoryEvents(events, 30, config.version) };
}
