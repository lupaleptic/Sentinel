// The sentence under the direction: how strong the trend is, whether the
// smaller timeframes agree, and when the next check is.
import type { IndicatorState } from './signals.ts';

export function strengthWord(state: IndicatorState, score: number | null): string {
  if (state !== 'UPTREND' && state !== 'DOWNTREND') {
    if (score === null) return 'No clear direction';
    return score > 0.25 ? 'No clear direction, leaning up' : score < -0.25 ? 'No clear direction, leaning down' : 'No clear direction';
  }
  const name = state === 'UPTREND' ? 'uptrend' : 'downtrend';
  if (score === null) return `${name[0].toUpperCase()}${name.slice(1)}`;
  const aligned = score * (state === 'UPTREND' ? 1 : -1);
  const word = aligned >= 0.6 ? 'Strong' : aligned >= 0.25 ? 'Steady' : aligned >= -0.1 ? 'Weak' : 'Fading';
  return `${word} ${name}`;
}

/**
 * Whether the smaller timeframes go with the selected one, from the same live
 * readings the chart draws (score −1..+1 each). Names the ones that are
 * turning, smallest first, e.g. "1M and 5M are turning up".
 */
export function smallerWord(state: IndicatorState, smaller: { label: string; score: number }[]): string | null {
  if (!smaller.length) return null;
  const list = (items: { label: string }[]) => items.length === 1 ? items[0].label
    : `${items.slice(0, -1).map((i) => i.label).join(', ')} and ${items.at(-1)!.label}`;
  if (state !== 'UPTREND' && state !== 'DOWNTREND') {
    const up = smaller.filter((p) => p.score > 0.25), down = smaller.filter((p) => p.score < -0.25);
    if (up.length > down.length) return up.length === smaller.length ? 'Smaller timeframes lean up' : `${list(up)} ${up.length === 1 ? 'leans' : 'lean'} up`;
    if (down.length > up.length) return down.length === smaller.length ? 'Smaller timeframes lean down' : `${list(down)} ${down.length === 1 ? 'leans' : 'lean'} down`;
    return 'Smaller timeframes are mixed';
  }
  const side = state === 'UPTREND' ? 1 : -1;
  const turning = smaller.filter((p) => p.score * side < -0.25);
  if (!turning.length) return 'Smaller timeframes agree';
  if (turning.length === smaller.length) return `Smaller timeframes are turning ${side > 0 ? 'down' : 'up'}`;
  return `${list(turning)} ${turning.length === 1 ? 'is' : 'are'} turning ${side > 0 ? 'down' : 'up'}`;
}

export function nextCheck(closedAt: number | null, now: number, live: boolean): string | null {
  if (!live || closedAt === null || !now) return null;
  const minutes = Math.max(0, Math.ceil((closedAt - now) / 60000));
  if (minutes < 1) return 'Next check in under a minute';
  if (minutes < 120) return `Next check in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `Next check in ${hours} h` : `Next check in ${Math.round(hours / 24)} days`;
}

