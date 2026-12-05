import { INTERVAL_MS, type Timeframe } from "./config.ts";

export type LiveReference = {
  symbol: string;
  interval: Timeframe;
  candleOpenTime: number;
  recordedAt: number;
  price: number;
  source?: "live" | "candle-close" | "confirmed-close";
  eventId?: string;
  version?: string;
  state?: "UPTREND" | "DOWNTREND";
  recovered?: boolean;
  direct?: boolean;
};
export type Recording = {
  status: "ready" | "saving" | "unsaved" | "unavailable";
  reference: LiveReference | null;
  history?: { from: number; through: number; candles: number };
};

export function readRecording(
  value: unknown,
  symbol: string,
  interval: Timeframe,
): Recording {
  const input = value as Recording | undefined;
  const unavailable: Recording = { status: "unavailable", reference: null };
  if (input?.status !== "ready") return unavailable;
  const history = input.history;
  if (history && (!Number.isFinite(history.from) || !Number.isFinite(history.through) ||
    !Number.isInteger(history.candles) || history.from < 0 ||
    history.through < history.from || history.candles < 0)) return unavailable;
  const metadata = history ? { history } : {};
  if (input.reference === null) return { status: "ready", reference: null, ...metadata };
  const r = input.reference;
  if (
    !r ||
    r.symbol !== symbol ||
    r.interval !== interval ||
    ![r.candleOpenTime, r.recordedAt, r.price].every(Number.isFinite) ||
    r.candleOpenTime < 0 ||
    r.price <= 0 ||
    r.recordedAt < r.candleOpenTime ||
    (r.source !== undefined && r.source !== "live" && r.source !== "candle-close") ||
    (r.source === "candle-close"
      ? r.recordedAt !== r.candleOpenTime + INTERVAL_MS[interval]
      : r.recordedAt >= r.candleOpenTime + INTERVAL_MS[interval])
  )
    return unavailable;
  return { status: "ready", reference: r, ...metadata };
}

// A real observation wins over a recovered close from the same candle.
// Across candles, always retain the most recent transition.
export function preferredReference(
  a: LiveReference | null | undefined,
  b: LiveReference | null | undefined,
): LiveReference | null {
  if (!a) return b ?? null;
  if (!b) return a;
  if (a.candleOpenTime !== b.candleOpenTime)
    return a.candleOpenTime > b.candleOpenTime ? a : b;
  if (a.source === "candle-close" && b.source !== "candle-close") return b;
  if (b.source === "candle-close" && a.source !== "candle-close") return a;
  return a.recordedAt <= b.recordedAt ? a : b;
}

export function priceMovement(
  price: number,
  referencePrice: number,
): number | null {
  if (
    ![price, referencePrice].every(Number.isFinite) ||
    price <= 0 ||
    referencePrice <= 0
  )
    return null;
  const result = ((price - referencePrice) / referencePrice) * 100;
  return Number.isFinite(result) ? result : null;
}

export function elapsedSince(recordedAt: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - recordedAt) / 1000));
  const parts = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  return parts.map((n) => String(n).padStart(2, "0")).join(":");
}
