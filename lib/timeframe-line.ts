// The overview line: one point per timeframe, right now. No past candles.
// It runs from the smallest timeframe (left) to the selected one (right).
// Height is each timeframe's live momentum (open candle included), from −1
// (strong down) to +1 (strong up); colour is its live trend: green uptrend,
// blue no confirmed trend, red downtrend. When the 3-minute turns up, the left
// of the line lifts and turns green while the selected timeframe stays put.
import type { Timeframe } from './config.ts';
import type { Candle } from './market-data.ts';
import { decideTrend, type TrendState } from './trend-engine.ts';
import type { StrategyParameters } from './strategy-config.ts';

export const SMALL_TO_LARGE: Timeframe[] = ['3m', '5m', '15m', '30m', '1h', '4h', '8h', '1d', '3d'];

// `earlier` is the same timeframe's momentum a few candles back: the dashed
// line, so the gap shows whether momentum is building or fading.
export type LinePoint = { timeframe: Timeframe; score: number; earlier: number; state: TrendState; x: number };

export const EARLIER_CANDLES = 3;

type Params = Pick<StrategyParameters, 'emaLength' | 'bbLength' | 'macdFast' | 'macdSlow'>;

/** Live reading of one timeframe from its candles (the last one may be open). */
export function liveReading(candles: Candle[], p: Params): { score: number; state: TrendState } | null {
  if (candles.length < Math.max(p.bbLength, p.macdSlow * 2)) return null;
  const step = (prev: number, v: number, n: number) => v * (2 / (n + 1)) + prev * (1 - 2 / (n + 1));
  let ema = candles[0].close, fast = ema, slow = ema;
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i].close;
    ema = step(ema, c, p.emaLength); fast = step(fast, c, p.macdFast); slow = step(slow, c, p.macdSlow);
  }
  const window = candles.slice(-p.bbLength).map((c) => c.close);
  const basis = window.reduce((a, b) => a + b, 0) / p.bbLength;
  const sd = Math.sqrt(window.reduce((a, b) => a + (b - basis) ** 2, 0) / p.bbLength);
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  // Both checks of the trend rule, each in Bollinger standard deviations.
  const score = sd > 0 ? (clamp((ema - basis) / (1.5 * sd)) + clamp((fast - slow) / (1.5 * sd))) / 2 : 0;
  const state = decideTrend({ ready: true, emaValue: ema, basisValue: basis, macdValue: fast - slow, macdLine: [] });
  return { score, state };
}

/** Points from the smallest timeframe with data up to the selected one, spread evenly. */
export function timeframeLine(series: Partial<Record<Timeframe, Candle[]>>, selected: Timeframe, p: Params): LinePoint[] | null {
  const ladder = SMALL_TO_LARGE.slice(0, SMALL_TO_LARGE.indexOf(selected) + 1);
  const read = ladder.map((tf) => ({ tf, r: series[tf]?.length ? liveReading(series[tf]!, p) : null }))
    .filter((x): x is { tf: Timeframe; r: NonNullable<ReturnType<typeof liveReading>> } => x.r !== null);
  if (read.at(-1)?.tf !== selected) return null;
  const n = read.length;
  return read.map(({ tf, r }, i) => {
    const earlier = liveReading(series[tf]!.slice(0, -EARLIER_CANDLES), p)?.score ?? r.score;
    return { timeframe: tf, ...r, earlier, x: n === 1 ? 1 : i / (n - 1) };
  });
}
