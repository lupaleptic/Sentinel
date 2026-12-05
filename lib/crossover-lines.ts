// The two lines of the overview chart: EMA (solid) and the Bollinger middle
// line, an SMA (dashed). They are the first check of the trend rule.
import type { Candle } from './market-data.ts';

export type CrossoverLines = { ema: number[]; basis: number[] };

/**
 * EMA and SMA of close for the `count` candles ending at the candle that opens
 * at `endTime` (inclusive). The EMA seeds from the first available close, the
 * same way the trend engine does; with the usual 400 candles loaded it has long
 * converged before the plotted window. Returns null when there is not enough
 * history yet.
 */
export function crossoverLines(candles: Candle[], endTime: number | null, count: number,
  emaLength: number, bbLength: number): CrossoverLines | null {
  if (endTime === null || count < 2) return null;
  const end = candles.findIndex((c) => c.openTime === endTime);
  if (end < 0 || end + 1 < count + bbLength - 1) return null;
  const alpha = 2 / (emaLength + 1);
  const ema: number[] = [], basis: number[] = [];
  let average = candles[0].close, sum = 0;
  for (let i = 0; i <= end; i++) {
    const close = candles[i].close;
    average = i === 0 ? close : close * alpha + average * (1 - alpha);
    sum += close;
    if (i >= bbLength) sum -= candles[i - bbLength].close;
    if (i > end - count) { ema.push(average); basis.push(sum / bbLength); }
  }
  return { ema, basis };
}

/** A smooth SVG path through the points (Catmull-Rom as cubic Béziers), never overshooting vertically past its neighbours. */
export function smoothPath(points: [number, number][]): string {
  if (!points.length) return '';
  const f = (n: number) => Math.round(n * 100) / 100;
  let d = `M${f(points[0][0])},${f(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    const clamp = (y: number) => Math.min(Math.max(y, Math.min(p1[1], p2[1])), Math.max(p1[1], p2[1]));
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, clamp(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, clamp(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}
