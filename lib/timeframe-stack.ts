// The overview chart: every timeframe as one layer of a stacked area chart,
// sampled at the selected timeframe's candles. Each layer's colour is that
// timeframe's trend at the time and its thickness is how far its EMA sits from
// the Bollinger middle line, in Bollinger standard deviations.
import { INTERVAL_MS, type Timeframe } from './config.ts';
import type { Candle } from './market-data.ts';
import { decideTrend, type TrendState } from './trend-engine.ts';
import type { StrategyParameters } from './strategy-config.ts';
import { smoothPath } from './crossover-lines.ts';

export const STACK_ORDER: Timeframe[] = ['1d', '12h', '4h', '1h', '30m', '15m', '5m', '1m'];

export type StackLayer = {
  timeframe: Timeframe;
  /** 0..1 per sample: |EMA − SMA| / (1.5 × standard deviation), capped. */
  strength: number[];
  state: TrendState[];
};
export type TimeframeStack = { times: number[]; layers: StackLayer[] };

type Read = { close: number; state: TrendState; strength: number };

/** Trend state and strength at every completed candle (null until the indicators have settled). */
export function readCandles(candles: Candle[], p: Pick<StrategyParameters, 'emaLength' | 'bbLength' | 'macdFast' | 'macdSlow'>): (Read | null)[] {
  const step = (prev: number, v: number, n: number) => v * (2 / (n + 1)) + prev * (1 - 2 / (n + 1));
  const settle = Math.max(p.bbLength, p.macdSlow * 2);
  let ema = 0, fast = 0, slow = 0;
  const out: (Read | null)[] = [];
  candles.forEach((c, i) => {
    ema = i ? step(ema, c.close, p.emaLength) : c.close;
    fast = i ? step(fast, c.close, p.macdFast) : c.close;
    slow = i ? step(slow, c.close, p.macdSlow) : c.close;
    if (i + 1 < settle || !c.closed) { out.push(null); return; }
    const window = candles.slice(i + 1 - p.bbLength, i + 1).map((k) => k.close);
    const basis = window.reduce((a, b) => a + b, 0) / p.bbLength;
    const sd = Math.sqrt(window.reduce((a, b) => a + (b - basis) ** 2, 0) / p.bbLength);
    const state = decideTrend({ ready: true, emaValue: ema, basisValue: basis, macdValue: fast - slow, macdLine: [] });
    const strength = sd > 0 ? Math.min(1, Math.abs(ema - basis) / (1.5 * sd)) : 0;
    out.push({ close: c.closeTime + 1, state, strength });
  });
  return out;
}

/**
 * Samples every timeframe at the close of each of the `count` selected
 * candles ending at `endTime`. A timeframe joins only when its history covers
 * the whole window. Larger timeframes come first (they sit at the bottom).
 */
export function timeframeStack(series: Partial<Record<Timeframe, Candle[]>>, selected: Timeframe,
  endTime: number | null, count: number, params: StrategyParameters): TimeframeStack | null {
  if (endTime === null || count < 2) return null;
  const dur = INTERVAL_MS[selected];
  const times = Array.from({ length: count }, (_, i) => endTime - (count - 1 - i) * dur + dur);
  const layers: StackLayer[] = [];
  for (const tf of STACK_ORDER) {
    const candles = series[tf];
    if (!candles?.length) continue;
    const reads = readCandles(candles, params).filter((r): r is Read => r !== null);
    if (!reads.length || reads[0].close > times[0] - dur) continue;
    const strength: number[] = [], state: TrendState[] = [];
    let k = 0;
    for (const t of times) {
      // Candles of this timeframe completed by t; a finer timeframe averages
      // its strength over the selected candle, and its state is the latest.
      while (k < reads.length && reads[k].close <= t) k++;
      if (k === 0) break;
      let sum = 0, n = 0;
      for (let j = k - 1; j >= 0 && reads[j].close > t - dur; j--) { sum += reads[j].strength; n++; }
      strength.push(n ? sum / n : reads[k - 1].strength);
      state.push(reads[k - 1].state);
    }
    if (state.length !== count) continue;
    layers.push({ timeframe: tf, strength, state });
  }
  return layers.length ? { times, layers } : null;
}

/** Layer colour: green, blue or red, darker for larger timeframes. */
export function layerColour(state: TrendState, rank: number, total: number, minLightness = 0): string {
  const hue = state === 'UPTREND' ? 150 : state === 'DOWNTREND' ? 357 : 228;
  const sat = state === 'NO CONFIRMED TREND' ? 70 : 62;
  const t = total > 1 ? rank / (total - 1) : 1;
  return `hsl(${hue} ${sat}% ${Math.max(minLightness, Math.round(36 + t * 38))}%)`;
}

export type StackBox = { x: number; width: number; top: number; bottom: number };

/**
 * SVG geometry for the stack. Layers stack from the largest timeframe at the
 * bottom; each gets an equal share of the height and its strength fills
 * 30–100% of that share. Labels sit at the right end, nudged apart so they
 * never overlap.
 */
export function stackGeometry(stack: TimeframeStack, box: StackBox, labelGap = 11) {
  const n = stack.times.length, total = stack.layers.length, unit = (box.bottom - box.top) / total;
  const x = (i: number) => box.x + (i / Math.max(1, n - 1)) * box.width;
  let base: [number, number][] = stack.times.map((_, i) => [x(i), box.bottom]);
  const layers = [];
  for (let rank = 0; rank < total; rank++) {
    const layer = stack.layers[rank];
    const top: [number, number][] = layer.strength.map((v, i) => [x(i), base[i][1] - unit * (0.3 + 0.7 * v)]);
    const edge = smoothPath(top);
    layers.push({
      timeframe: layer.timeframe, state: layer.state, edge,
      area: `${edge} L${smoothPath([...base].reverse()).slice(1)} Z`,
      stops: layer.state.map((state, i) => ({ offset: i / Math.max(1, n - 1), colour: layerColour(state, rank, total) })),
      mid: (top[n - 1][1] + base[n - 1][1]) / 2,
    });
    base = top;
  }
  const labels = layers.map((l, rank) => ({ timeframe: l.timeframe, y: l.mid, colour: layerColour(l.state[n - 1], rank, total, 64) }));
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 1; i < labels.length; i++) {
      const overlap = labelGap - (labels[i - 1].y - labels[i].y);
      if (overlap > 0) { labels[i - 1].y += overlap / 2; labels[i].y -= overlap / 2; }
    }
    for (const l of labels) l.y = Math.min(box.bottom - 3, Math.max(box.top + 4, l.y));
  }
  return { layers, labels, top: layers[total - 1].edge };
}
