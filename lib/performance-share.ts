import { PAIRS, TF_LABEL, type Timeframe } from "./config.ts";
import { elapsedSince, priceMovement, type Recording } from "./live-reference.ts";
import type { Transition } from "./market-data.ts";
import type { IndicatorState } from "./signals.ts";
import { TREND_VERSION } from './trend-engine.ts';
import { marketTicker } from './market-source.ts';

export type PerformanceSnapshot = Readonly<{
  symbol: string;
  name: string;
  ticker: string;
  timeframe: Timeframe;
  state: "UPTREND" | "DOWNTREND";
  price: number;
  referencePrice: number;
  referenceTime: number;
  referenceSource: "confirmed-close";
  eventId: string;
  methodologyVersion: string;
  recovered: boolean;
  direct: boolean;
  capturedAt: number;
  percentage: string;
  tone: "positive" | "negative" | "neutral";
  elapsed: string;
}>;

export function performanceSnapshot({
  symbol, timeframe, state, recording, price, sampledAt, now, stale, market, version = TREND_VERSION,
}: {
  symbol: string;
  market?: {symbol:string;name:string;ticker:string};
  version?: string;
  timeframe: Timeframe;
  state: IndicatorState;
  recording: Recording | null;
  price?: number;
  sampledAt?: number;
  now: number;
  stale: boolean;
  transition: Transition;
}): PerformanceSnapshot | null {
  const pair = market ?? PAIRS.find((item) => item.symbol === symbol);
  const reference = recording?.reference;
  if (!pair || !reference || stale || price === undefined ||
    (state !== "UPTREND" && state !== "DOWNTREND") || recording?.status !== "ready" ||
    reference.source !== "confirmed-close" || reference.version !== version ||
    !reference.eventId || (reference.state !== "UPTREND" && reference.state !== "DOWNTREND") ||
    reference.state !== state ||
    reference.symbol !== symbol || reference.interval !== timeframe ||
    !Number.isFinite(now) || !Number.isFinite(reference.recordedAt) ||
    sampledAt === undefined || !Number.isFinite(sampledAt) || sampledAt < reference.recordedAt ||
    reference.recordedAt < 0 || now < reference.recordedAt) return null;
  const change = priceMovement(price, reference.price);
  if (change === null) return null;
  const rounded = Math.round(change * 100) / 100;
  return Object.freeze({
    symbol, name: symbol === 'TONUSDT' ? 'Gram (formerly TON)' : pair.name, ticker: marketTicker(symbol), timeframe, state: reference.state, price,
    referencePrice: reference.price,
    referenceTime: reference.recordedAt,
    referenceSource: "confirmed-close", eventId: reference.eventId,
    methodologyVersion: reference.version, recovered: Boolean(reference.recovered), direct: Boolean(reference.direct),
    capturedAt: now,
    percentage: `${rounded > 0 ? "+" : ""}${rounded === 0 ? "0.00" : rounded.toFixed(2)}%`,
    tone: rounded > 0 ? "positive" : rounded < 0 ? "negative" : "neutral",
    elapsed: elapsedSince(reference.recordedAt, now),
  });
}

export function sharePrice(price: number): string {
  const digits = price >= 1 ? 2 : Math.min(10, Math.max(4, Math.ceil(-Math.log10(price)) + 3));
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(price);
}

export function shareTimestamp(time: number): string {
  return `${new Date(time).toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

export function performanceShareText(snapshot: PerformanceSnapshot): string {
  return `${snapshot.ticker}/USDT · ${TF_LABEL[snapshot.timeframe]} · ${snapshot.percentage}\n` +
    `Price change since confirmation · ${snapshot.elapsed}\n` +
    `Reference ${sharePrice(snapshot.referencePrice)} → ${sharePrice(snapshot.price)} USDT\n` +
    `${snapshot.direct ? "Recovered reading; shared history unavailable.\n" : snapshot.recovered ? "Recovered from completed candles.\n" : ""}` +
    `${shareTimestamp(snapshot.capturedAt)}\nPerpetual futures · Sentinel · Price movement, not a trade return.`;
}

// Start from the public origin, never a URL containing account or session parameters.
// Public link placed in share text. Set NEXT_PUBLIC_SENTINEL_SHARE_URL at build time.
export const SENTINEL_SHARE_URL = (process.env.NEXT_PUBLIC_SENTINEL_SHARE_URL || "http://127.0.0.1:8787").replace(/\/+$/, "");

export function socialShareUrl(target: "x" | "telegram", text: string): string {
  const params = new URLSearchParams({ text, url: SENTINEL_SHARE_URL });
  return `${target === "x" ? "https://x.com/intent/tweet" : "https://t.me/share/url"}?${params}`;
}
