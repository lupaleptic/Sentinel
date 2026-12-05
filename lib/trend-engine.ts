import {DEFAULT_STRATEGY, DEFAULT_PARAMETERS, DEFAULT_VERSION, type StrategyConfig} from './strategy-config.ts';
import { INTERVAL_MS, type Timeframe } from './config.ts';
import { validCandle, type Candle } from './market-data.ts';
import type { IndicatorState, Snapshot } from './signals.ts';

// Versioned, deterministic rules. Change the version whenever decision or
// recording rules change.
export const TREND_VERSION = DEFAULT_VERSION;
export type TrendState = Exclude<IndicatorState, 'UNAVAILABLE'>;
export const NEUTRAL: TrendState = 'NO CONFIRMED TREND';
export type Reading = Snapshot;
export type TrendEvent = {
  id: string; symbol: string; interval: Timeframe; version: string;
  state: TrendState; previousState: TrendState;
  candleOpenTime: number; confirmedAt: number; price: number;
  observedAt: number; source: 'observed' | 'recovered';
  startsPerformance: boolean;
  endedEventId: string | null; endedPercentage: number | null;
};
export type TrendMemory = {
  version: string; config?: StrategyConfig; count: number; last: Candle | null;
  /** EMA of close (emaLength), MACD fast and slow EMAs. */
  ema: number; fast: number; slow: number;
  /** Last bbLength closes for the Bollinger middle line (SMA). */
  closes: number[];
  /** Recent MACD line values for the momentum chart. */
  macd: number[];
  // Only an uninterrupted confirmed direction owns an active performance period.
  state: TrendState; activeEvent: TrendEvent | null;
  snapshot: Reading | null;
};
export function createTrendMemory(config: StrategyConfig = DEFAULT_STRATEGY): TrendMemory {
  return { version: config.version, config: structuredClone(config), count: 0, last: null, ema: 0, fast: 0, slow: 0,
    closes: [], macd: [], state: NEUTRAL, activeEvent: null, snapshot: null };
}

const step = (previous: number, value: number, length: number) => value * (2 / (length + 1)) + previous * (1 - 2 / (length + 1));

function readCandle(m: TrendMemory, c: Candle): Reading {
  if ((!m.config && m.version !== TREND_VERSION) || (m.config && m.config.version !== m.version)) throw new Error("Strategy checkpoint configuration mismatch");
  const p = m.config?.parameters ?? DEFAULT_PARAMETERS;
  const first = !m.last;
  // EMAs seed from the first close, then use alpha = 2 / (length + 1).
  m.ema = first ? c.close : step(m.ema, c.close, p.emaLength);
  m.fast = first ? c.close : step(m.fast, c.close, p.macdFast);
  m.slow = first ? c.close : step(m.slow, c.close, p.macdSlow);
  m.closes = [...m.closes.slice(-(p.bbLength - 1)), c.close];
  const basis = m.closes.length === p.bbLength ? m.closes.reduce((a, b) => a + b, 0) / p.bbLength : Number.NaN;
  const macdValue = m.fast - m.slow;
  m.macd = [...m.macd.slice(-59), macdValue];
  m.count++;
  m.last = { ...c };
  return m.snapshot = {
    ready: m.count >= p.warmup && Number.isFinite(basis),
    emaValue: m.ema, basisValue: basis, macdValue, macdLine: [...m.macd],
  };
}

/** EMA vs BB middle line and MACD line vs zero must agree; equality is undecided. */
export function decideTrend(s: Reading): TrendState {
  if (!s.ready) return NEUTRAL;
  if (s.emaValue > s.basisValue && s.macdValue > 0) return 'UPTREND';
  if (s.emaValue < s.basisValue && s.macdValue < 0) return 'DOWNTREND';
  return NEUTRAL;
}

export function advanceClosed(m: TrendMemory, c: Candle, symbol: string, interval: Timeframe,
  observedAt: number, record = true): TrendEvent | null {
  const duration = INTERVAL_MS[interval];
  if (!validCandle(c) || !c.closed || c.closeTime - c.openTime !== duration - 1 ||
    c.closeTime >= observedAt || (m.last && c.openTime !== m.last.openTime + duration))
    throw new Error('A complete consecutive candle is required');
  const snapshot = readCandle(m, c);
  const next = decideTrend(snapshot);
  if (next === m.state) return null;
  const previousState = m.state;
  const startsPerformance = record && next !== NEUTRAL;
  const previous = record ? m.activeEvent : null;
  m.state = next;
  const confirmedAt = c.closeTime + 1;
  const event: TrendEvent = {
    id: `${m.version}:${symbol}:${interval}:${confirmedAt}`, symbol, interval, version: m.version,
    state: next, previousState, candleOpenTime: c.openTime, confirmedAt, price: c.close, observedAt,
    source: observedAt - confirmedAt <= 15000 ? 'observed' : 'recovered', startsPerformance,
    endedEventId: previous?.id ?? null,
    endedPercentage: previous ? (c.close - previous.price) / previous.price * 100 : null,
  };
  // Neutral closes the previous period at this completed candle's price.
  // Every later confirmation starts afresh, including the same direction.
  if (!record || next === NEUTRAL) m.activeEvent = null;
  else if (startsPerformance) m.activeEvent = event;
  return record ? event : null;
}

export function previewTrend(memory: TrendMemory, candle: Candle, interval: Timeframe) {
  if (candle.closed || !memory.last || candle.openTime !== memory.last.openTime + INTERVAL_MS[interval] || !validCandle(candle)) return null;
  const copy = structuredClone(memory);
  const snapshot = readCandle(copy, candle);
  return { snapshot, state: decideTrend(snapshot) };
}

export type TrendResult = {
  marketSource?: string;
  version: string; symbol: string; interval: Timeframe;
  origin?: 'shared' | 'direct';
  through: number; coverageFrom: number; observedAt: number;
  memory: TrendMemory; events: TrendEvent[];
};
