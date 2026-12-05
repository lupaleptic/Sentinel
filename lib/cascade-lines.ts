// The overview chart's line, zooming in towards now. The left part is the
// selected timeframe; each smaller timeframe then takes over a closer slice of
// time, so the right end (the tail) is the live 1-minute line. Every point
// carries its own timeframe's EMA, Bollinger middle line and trend, so when a
// small timeframe turns, the tail bends and changes colour first.
import { INTERVAL_MS, type Timeframe } from './config.ts';
import type { Candle } from './market-data.ts';
import { decideTrend, type TrendState } from './trend-engine.ts';
import type { StrategyParameters } from './strategy-config.ts';

export const SMALL_TO_LARGE: Timeframe[] = ['1m', '5m', '15m', '30m', '1h', '4h', '12h', '1d'];

export type CascadePoint = {
  timeframe: Timeframe; openTime: number; ema: number; basis: number;
  state: TrendState; forming: boolean; x: number;
};
export type CascadeZone = { timeframe: Timeframe; from: number; to: number };
export type Cascade = { points: CascadePoint[]; zones: CascadeZone[] };

type Params = Pick<StrategyParameters, 'emaLength' | 'bbLength' | 'macdFast' | 'macdSlow'>;

/** Candles of the selected timeframe in its zone, and of each smaller one. */
export const SELECTED_CANDLES = 40, ZOOM_CANDLES = 16;
/** Share of the width for the selected timeframe when smaller ones follow. */
const SELECTED_WIDTH = 0.45;

function readings(candles: Candle[], p: Params) {
  const step = (prev: number, v: number, n: number) => v * (2 / (n + 1)) + prev * (1 - 2 / (n + 1));
  const settle = Math.max(p.bbLength, p.macdSlow * 2);
  let ema = 0, fast = 0, slow = 0, sum = 0;
  return candles.map((c, i) => {
    ema = i ? step(ema, c.close, p.emaLength) : c.close;
    fast = i ? step(fast, c.close, p.macdFast) : c.close;
    slow = i ? step(slow, c.close, p.macdSlow) : c.close;
    sum += c.close;
    if (i >= p.bbLength) sum -= candles[i - p.bbLength].close;
    if (i + 1 < settle) return null;
    const basis = sum / p.bbLength;
    return { openTime: c.openTime, ema, basis, forming: !c.closed,
      state: decideTrend({ ready: true, emaValue: ema, basisValue: basis, macdValue: fast - slow, macdLine: [] }) };
  });
}

/**
 * Zone i runs from `now − N × its candle length` to where the next smaller
 * timeframe starts; the selected zone reaches back SELECTED_CANDLES candles,
 * the others ZOOM_CANDLES. Timeframes without data are skipped. Only the
 * smallest zone includes its open candle, so the tail moves live.
 */
export function cascadeLines(series: Partial<Record<Timeframe, Candle[]>>, selected: Timeframe, p: Params): Cascade | null {
  const ladder = SMALL_TO_LARGE.slice(0, SMALL_TO_LARGE.indexOf(selected) + 1).reverse()
    .filter((tf) => (series[tf]?.length ?? 0) > Math.max(p.bbLength, p.macdSlow * 2) + ZOOM_CANDLES);
  if (ladder[0] !== selected) return null;
  const smallest = ladder.at(-1)!;
  const tail = series[smallest]!.at(-1)!;
  const now = tail.openTime + INTERVAL_MS[smallest];
  const start = (i: number) => now - (i === 0 ? SELECTED_CANDLES : ZOOM_CANDLES) * INTERVAL_MS[ladder[i]];
  const widths = ladder.length === 1 ? [1] : ladder.map((_, i) => i === 0 ? SELECTED_WIDTH : (1 - SELECTED_WIDTH) / (ladder.length - 1));
  const points: CascadePoint[] = [], zones: CascadeZone[] = [];
  let left = 0;
  ladder.forEach((tf, i) => {
    const from = start(i), to = i + 1 < ladder.length ? start(i + 1) : Infinity;
    const last = i === ladder.length - 1;
    const rows = readings(series[tf]!, p).filter((r): r is NonNullable<typeof r> =>
      r !== null && r.openTime >= from && r.openTime < to && (last || !r.forming));
    if (!rows.length) { left += widths[i]; return; }
    zones.push({ timeframe: tf, from: left, to: left + widths[i] });
    rows.forEach((r, k) => {
      // Points sit in the middle of their slot, so zones join without overlap.
      points.push({ ...r, timeframe: tf, x: left + ((k + 0.5) / rows.length) * widths[i] });
    });
    left += widths[i];
  });
  if (points.length < 2) return null;
  // Each timeframe smooths differently, so the lines step where one zone hands
  // over to the next. Ease each zone in from the previous zone's last values
  // over its first few points instead of jumping.
  const BLEND = 4;
  for (let i = 1; i < points.length; i++) {
    if (points[i].timeframe === points[i - 1].timeframe) continue;
    const from = points[i - 1];
    for (let k = 0; k < BLEND && points[i + k]?.timeframe === points[i].timeframe; k++) {
      const t = (k + 1) / (BLEND + 1), q = points[i + k];
      q.ema = from.ema + (q.ema - from.ema) * t;
      q.basis = from.basis + (q.basis - from.basis) * t;
    }
  }
  // Stretch so the line starts at the left edge and ends at the right edge.
  const x0 = points[0].x, x1 = points.at(-1)!.x;
  for (const pt of points) pt.x = (pt.x - x0) / (x1 - x0);
  for (const z of zones) { z.from = Math.max(0, (z.from - x0) / (x1 - x0)); z.to = Math.min(1, (z.to - x0) / (x1 - x0)); }
  return { points, zones };
}
