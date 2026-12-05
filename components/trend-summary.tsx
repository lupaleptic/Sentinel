"use client";
// One plain sentence under the direction that answers the three questions a
// reader has: how strong is it, are the smaller timeframes with it, and when
// can it change. Example: "Strong downtrend. Smaller timeframes agree. Next
// check in 24 min."
import { TF_LABEL, type Timeframe } from '../lib/config';
import type { IndicatorState } from '../lib/signals';
import type { Candle } from '../lib/market-data';
import { strengthWord, smallerWord, nextCheck } from '../lib/trend-summary';
import { timeframeLine } from '../lib/timeframe-line';
import { useRuntime } from './runtime-provider';

export function TrendSummary({ selected, state, series, closedAt, now, live, stale }: {
  selected: Timeframe; state: IndicatorState; series: Partial<Record<Timeframe, Candle[]>>;
  closedAt: number | null; now: number; live: boolean; stale: boolean;
}) {
  const parameters = useRuntime().strategy.parameters;
  if (state === 'UNAVAILABLE') return <section className="momentum-scale trend-summary" aria-label="Trend summary" />;
  // Same live readings as the chart, so the sentence and the line agree.
  const line = timeframeLine(series, selected, parameters);
  const score = line?.at(-1)?.score ?? null;
  const smaller = (line ?? []).slice(0, -1).map((p) => ({ label: TF_LABEL[p.timeframe], score: p.score }));
  const parts = [strengthWord(state, score), smallerWord(state, smaller), stale ? 'Data delayed' : nextCheck(closedAt, now, live)]
    .filter((p): p is string => !!p);
  return (
    <section className={`momentum-scale trend-summary ${stale ? 'is-stale' : ''}`} aria-label="Trend summary">
      <p>{parts.map((p, i) => <span key={i}>{p}.</span>)}</p>
    </section>
  );
}
