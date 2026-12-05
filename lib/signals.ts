export type IndicatorState =
  | "UPTREND"
  | "DOWNTREND"
  | "NO CONFIRMED TREND"
  | "UNAVAILABLE";

/** Reading from the last completed (or previewed) candle. */
export type Snapshot = {
  ready: boolean;
  /** EMA of close (default 5). */
  emaValue: number;
  /** Bollinger Bands middle line: SMA of close (default 20). */
  basisValue: number;
  /** MACD line: fast EMA - slow EMA of close (default 5 / 24). */
  macdValue: number;
  /** Recent MACD line values (oldest first) for the momentum chart. */
  macdLine: number[];
};

export const EMPTY_SNAPSHOT: Snapshot = { ready: false, emaValue: Number.NaN, basisValue: Number.NaN, macdValue: Number.NaN, macdLine: [] };

export function direction(
  value: number,
  threshold = 0,
): "positive" | "negative" | "neutral" {
  return value > threshold
    ? "positive"
    : value < threshold
      ? "negative"
      : "neutral";
}
