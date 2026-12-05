import { INTERVAL_MS, type Timeframe } from "./config.ts";
import type { LiveReference, Recording } from "./live-reference.ts";
import { isCurrentMarketSource, MARKET_SOURCE } from './market-source.ts';

export type Candle = {
  openTime: number;
  closeTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  closed: boolean;
};
export type MarketData = {
  marketSource?: string;
  symbol: string;
  interval: Timeframe;
  candles: Candle[];
  fetchedAt: number;
  recording?: Recording;
};
export type Transition = {
  phase: "live" | "closed";
  openTime: number;
  direction: -1 | 0 | 1;
};
const number = (v: unknown) =>
  typeof v === "number" || (typeof v === "string" && v.trim() !== "")
    ? Number(v)
    : NaN;

export function validCandle(c: Candle): boolean {
  return (
    [c.openTime, c.closeTime, c.open, c.high, c.low, c.close].every(
      Number.isFinite,
    ) &&
    c.openTime >= 0 &&
    c.closeTime > c.openTime &&
    c.low > 0 &&
    c.low <= Math.min(c.open, c.close) &&
    c.high >= Math.max(c.open, c.close) &&
    typeof c.closed === "boolean"
  );
}

export function parseKlines(
  rows: unknown,
  symbol: string,
  interval: Timeframe,
  now: number,
  minimumCandles = 80,
): MarketData {
  if (!Array.isArray(rows) || rows.length < minimumCandles || rows.length > 1000)
    throw new Error("Incomplete candle history");
  const candles = rows.map((row: unknown) => {
    if (!Array.isArray(row) || row.length < 7)
      throw new Error("Invalid candle");
    const c: Candle = {
      openTime: number(row[0]),
      open: number(row[1]),
      high: number(row[2]),
      low: number(row[3]),
      close: number(row[4]),
      closeTime: number(row[6]),
      closed: number(row[6]) < now,
    };
    if (!validCandle(c)) throw new Error("Invalid candle");
    return c;
  });
  validateHistory(candles, interval, now, minimumCandles);
  return { marketSource: MARKET_SOURCE, symbol, interval, candles, fetchedAt: now };
}

export function validateHistory(
  candles: Candle[],
  interval: Timeframe,
  now: number,
  minimumCandles = 80,
) {
  if (
    !(interval in INTERVAL_MS) ||
    candles.length < minimumCandles ||
    candles.length > 1000
  )
    throw new Error("Invalid candle history");
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (
      !validCandle(c) ||
      c.openTime > now + 5000 ||
      c.closeTime - c.openTime !== INTERVAL_MS[interval] - 1 ||
      (i > 0 && c.openTime - candles[i - 1].openTime !== INTERVAL_MS[interval])
    )
      throw new Error("Invalid or missing candle interval");
    if (i < candles.length - 1 && !c.closed)
      throw new Error("Incomplete historical candle");
  }
  if (now - candles[candles.length - 1].closeTime > 15000)
    throw new Error("Outdated candle history");
}

export function validateMarketData(
  value: unknown,
  symbol: string,
  interval: Timeframe,
  minimumCandles = 80,
): MarketData {
  const data = value as MarketData;
  if (
    !data ||
    !isCurrentMarketSource(data.marketSource) ||
    data.symbol !== symbol ||
    data.interval !== interval ||
    !Number.isFinite(data.fetchedAt) ||
    !Array.isArray(data.candles)
  )
    throw new Error("Wrong market response");
  validateHistory(data.candles, interval, data.fetchedAt, minimumCandles);
  return data;
}


export function mergeCandle(
  history: Candle[],
  next: Candle,
  interval: Timeframe,
): Candle[] | null {
  if (
    !validCandle(next) ||
    next.closeTime - next.openTime !== INTERVAL_MS[interval] - 1 ||
    !history.length
  )
    return null;
  const last = history.at(-1)!;
  if (next.openTime === last.openTime) {
    if (last.closed && !next.closed) return history;
    return [...history.slice(0, -1), next];
  }
  // Only advance after an explicitly closed candle. Gaps require a fresh REST snapshot.
  if (next.openTime === last.openTime + INTERVAL_MS[interval] && last.closed)
    return [...history.slice(-399), next];
  return next.openTime < last.openTime ? history : null;
}

export function lastTransitionClose(
  data: MarketData,
  values: number[],
  reference?: LiveReference | null,
): number | null {
  if (values.length !== data.candles.length) return null;
  let baseline = 0;
  let closedAt: number | null = null;
  let latestClosedAt = 0;
  for (let i = 0; i < data.candles.length; i++) {
    const candle = data.candles[i],
      value = values[i];
    if (!candle.closed || !Number.isFinite(value)) continue;
    // Normalized closeTime is the inclusive final millisecond of the interval.
    // Present its completion boundary, e.g. 11:00:00 rather than 10:59:59.999.
    latestClosedAt = candle.closeTime + 1;
    if (i >= 79 && baseline && (value === 0 || Math.sign(value) !== baseline))
      closedAt = latestClosedAt;
    if (value !== 0) baseline = Math.sign(value);
  }
  // An observed intrabar crossing can reverse before close and disappear from
  // the final signal values. Its saved candle still supplies the correct close.
  if (
    reference?.symbol === data.symbol &&
    reference.interval === data.interval
  ) {
    const recordedClose = reference.candleOpenTime + INTERVAL_MS[data.interval];
    if (recordedClose <= latestClosedAt)
      closedAt = Math.max(closedAt ?? 0, recordedClose);
  }
  return closedAt;
}
