// Momentum scale: how the smaller timeframes line up with the selected one.
// Each smaller timeframe votes +1 (Uptrend), 0 (No confirmed trend) or -1
// (Downtrend); the nearest one counts most (weights 1, 1/2, 1/3, ...).
// The result is a continuous score from -1 (all down) to +1 (all up).
import type { Timeframe } from './config.ts';
import type { IndicatorState } from './signals.ts';

export const TIMEFRAME_ORDER: Timeframe[] = ['3m', '5m', '15m', '30m', '1h', '4h', '8h', '1d', '3d'];

export type Momentum =
  | { kind: 'none' }            // selected timeframe is the smallest
  | { kind: 'unavailable' }     // smaller timeframes locked or without data
  | { kind: 'ready'; score: number; label: string; tone: 'up' | 'down' | 'neutral'; used: Timeframe[] };

const vote = (s: IndicatorState | undefined) => s === 'UPTREND' ? 1 : s === 'DOWNTREND' ? -1 : s === 'NO CONFIRMED TREND' ? 0 : null;

export function momentumScale(selected: Timeframe, current: IndicatorState, states: Partial<Record<Timeframe, IndicatorState>>): Momentum {
  const lower = TIMEFRAME_ORDER.slice(0, TIMEFRAME_ORDER.indexOf(selected)).reverse();
  if (!lower.length) return { kind: 'none' };
  let total = 0, weight = 0;
  const used: Timeframe[] = [];
  lower.forEach((tf, i) => {
    const v = vote(states[tf]);
    if (v === null) return;
    total += v / (i + 1);
    weight += 1 / (i + 1);
    used.push(tf);
  });
  if (!weight) return { kind: 'unavailable' };
  const score = total / weight;
  const tone = score > 1 / 3 ? 'up' : score < -1 / 3 ? 'down' : 'neutral';
  const side = current === 'UPTREND' ? 1 : current === 'DOWNTREND' ? -1 : 0;
  let label: string;
  if (side === 0) label = tone === 'up' ? 'Leaning up' : tone === 'down' ? 'Leaning down' : 'Mixed';
  else {
    const aligned = score * side;
    label = aligned > 1 / 3 ? 'Building' : aligned < -1 / 3 ? 'Easing' : 'Mixed';
  }
  return { kind: 'ready', score, label, tone, used: used.reverse() };
}
