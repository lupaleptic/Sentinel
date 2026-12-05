// Maps each point of the momentum chart to its candle and to the confirmed
// trend state the shared record held after that candle closed.
import { INTERVAL_MS, type Timeframe } from './config.ts';
import type { TrendEvent, TrendState } from './trend-engine.ts';

export type TimelinePoint = {
  index: number;
  openTime: number;
  /** Moment the candle closed (= when a change on it was confirmed). */
  confirmTime: number;
  /** Still-forming candle: drawn as a preview, never a confirmed state. */
  forming: boolean;
  /** Confirmed state after this candle closed; null when not known. */
  state: TrendState | null;
  /** Confirmed change that happened on this candle, if any. */
  change: TrendEvent | null;
};

/**
 * @param count     number of plotted points (consecutive candles)
 * @param endTime   open time of the last plotted point
 * @param forming   whether the last point is the open (forming) candle
 * @param events    recorded confirmations for this market/timeframe/version (any order)
 * @param current   confirmed state now (used when no change is recorded in range)
 * @param coverageFrom start of the recorded history; earlier points are unknown
 */
export function chartTimeline(count: number, endTime: number | null, timeframe: Timeframe, forming: boolean,
  events: TrendEvent[], current: TrendState | null, coverageFrom: number | null): TimelinePoint[] {
  if (count < 1 || endTime === null) return [];
  const step = INTERVAL_MS[timeframe];
  const sorted = events.filter(e => e.interval === timeframe).sort((a, b) => a.confirmedAt - b.confirmedAt);
  const byTime = new Map(sorted.map(e => [e.confirmedAt, e]));
  const earliest = sorted[0];
  return Array.from({ length: count }, (_, index) => {
    const openTime = endTime - (count - 1 - index) * step;
    const confirmTime = openTime + step;
    const isForming = forming && index === count - 1;
    let state: TrendState | null = null;
    if (!isForming && (coverageFrom === null || confirmTime >= coverageFrom)) {
      let latest: TrendEvent | undefined;
      for (const e of sorted) { if (e.confirmedAt <= confirmTime) latest = e; else break; }
      state = latest ? latest.state : earliest ? earliest.previousState : current;
    }
    return { index, openTime, confirmTime, forming: isForming, state, change: isForming ? null : byTime.get(confirmTime) ?? null };
  });
}

export const stateName = (state: TrendState | null) =>
  state === 'UPTREND' ? 'Uptrend' : state === 'DOWNTREND' ? 'Downtrend' : state === null ? 'Not recorded' : 'No confirmed trend';
