// The overview chart: the selected timeframe and every smaller one as stacked
// bands, each coloured by that timeframe's live momentum. The colour runs from
// green (up) through blue (undecided) to red (down) and follows the forming
// candle, so it changes in real time.
import { INTERVAL_MS, type Timeframe } from './config.ts';
import type { Candle } from './market-data.ts';
import type { StrategyParameters } from './strategy-config.ts';

export const SMALL_TO_LARGE: Timeframe[] = ['1m', '5m', '15m', '30m', '1h', '4h', '12h', '1d'];

type Params = Pick<StrategyParameters, 'emaLength' | 'bbLength' | 'macdFast' | 'macdSlow'>;

/**
 * Live momentum from -1 (down) to +1 (up), forming candle included. It averages
 * the two checks of the trend rule, each scaled by the Bollinger standard
 * deviation: EMA vs the middle line, and the MACD line vs zero. Both pointing
 * the same way strongly gives ±1; disagreement lands near 0. Null without
 * enough history.
 */
export function liveMomentum(candles: Candle[], p: Params): number | null {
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
  if (!(sd > 0)) return 0;
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return (clamp((ema - basis) / (1.5 * sd)) + clamp((fast - slow) / (1.5 * sd))) / 2;
}

export type Family = 'up' | 'neutral' | 'down' | 'none';
export const momentumFamily = (score: number | null): Family =>
  score === null ? 'none' : score > 0.2 ? 'up' : score < -0.2 ? 'down' : 'neutral';

const FAMILIES: Record<Family, { hue: [number, number]; sat: [number, number]; light: [number, number] }> = {
  up: { hue: [148, 168], sat: [58, 70], light: [52, 20] },
  neutral: { hue: [222, 236], sat: [72, 58], light: [62, 24] },
  down: { hue: [354, 338], sat: [76, 64], light: [60, 22] },
  none: { hue: [0, 0], sat: [0, 0], light: [40, 18] },
};

/**
 * A band's gradient: a family (green up, blue undecided, red down) running
 * from a bright shade at the left to a deep one that fades into the
 * background. Stronger momentum is brighter; higher bands are a little lighter
 * so stacked bands of one family stay apart.
 */
export function momentumGradient(score: number | null, rank = 0) {
  const f = FAMILIES[momentumFamily(score)];
  const strength = score === null ? 0 : Math.min(1, Math.abs(score));
  const hsl = (t: number, lift = 0) => `hsl(${Math.round(f.hue[0] + (f.hue[1] - f.hue[0]) * t)} ${Math.round(f.sat[0] + (f.sat[1] - f.sat[0]) * t)}% ${Math.round(f.light[0] + (f.light[1] - f.light[0]) * t + lift)}%)`;
  const lift = Math.min(10, rank * 2.5) - (1 - strength) * 8;
  return { bright: hsl(0, lift), deep: hsl(1, lift / 2), opacity: 0.72 + 0.26 * strength };
}

export const momentumWord = (score: number | null) => score === null ? 'No data'
  : score > 0.6 ? 'Strong up' : score > 0.2 ? 'Leaning up' : score < -0.6 ? 'Strong down' : score < -0.2 ? 'Leaning down' : 'Undecided';

export type Box = { width: number; height: number };
export type Band = { timeframe: Timeframe; selected: boolean; top: number; shoulder: number; points: string };

/**
 * Bands from the selected timeframe (bottom, thickest) up to the smallest. Each
 * band is flat to its shoulder, then slopes to one shared point on the bottom
 * edge. Shoulders sit on a log scale of the timeframe's length, so smaller
 * timeframes end further left.
 */
export function bandLayout(selected: Timeframe, box: Box): { bands: Band[]; apex: number } {
  const list = SMALL_TO_LARGE.slice(0, SMALL_TO_LARGE.indexOf(selected) + 1).reverse();
  const W = box.width, H = box.height, apex = W * 0.94;
  const base = H * 0.3, rest = list.length > 1 ? Math.min(H * 0.15, (H * 0.86 - base) / (list.length - 1)) : 0;
  const right = W * 0.8, left = Math.max(W * 0.26, right - (list.length - 1) * W * 0.16);
  const logs = list.map((tf) => Math.log(INTERVAL_MS[tf]));
  const lo = logs.at(-1)!, hi = logs[0];
  const bands = list.map((tf, i) => {
    const top = H - base - i * rest;
    const shoulder = hi === lo ? right : left + ((logs[i] - lo) / (hi - lo)) * (right - left);
    const f = (n: number) => Math.round(n * 10) / 10;
    return { timeframe: tf, selected: i === 0, top: f(top), shoulder: f(shoulder),
      points: `0,${H} 0,${f(top)} ${f(shoulder)},${f(top)} ${f(apex)},${H}` };
  });
  return { bands, apex };
}
