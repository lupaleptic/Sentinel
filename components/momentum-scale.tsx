"use client";
import { TF_LABEL, type Timeframe } from '../lib/config';
import type { IndicatorState } from '../lib/signals';
import { momentumScale } from '../lib/momentum';

export function MomentumScale({ selected, state, states, stale }: {
  selected: Timeframe; state: IndicatorState; states: Partial<Record<Timeframe, IndicatorState>>; stale: boolean;
}) {
  const m = momentumScale(selected, state, states);
  const ready = m.kind === 'ready';
  const percent = ready ? Math.round(m.score * 100) : 0;
  const value = m.kind === 'none' ? 'No smaller timeframe' : m.kind === 'unavailable' ? 'Unavailable' : m.label;
  const note = m.kind === 'none' ? 'This is the smallest timeframe.'
    : m.kind === 'unavailable' ? 'Smaller timeframes are not available.'
    : `From ${m.used.map(tf => TF_LABEL[tf]).join(', ')}`;
  return <section className={`momentum-scale ${stale ? 'is-stale' : ''}`} data-tone={ready ? m.tone : 'muted'} aria-label="Momentum">
    <div className="momentum-scale-head">
      <span>Momentum</span>
      <strong>{value}</strong>
    </div>
    <div className="momentum-track" role="meter" aria-label="Smaller timeframes, from downtrend to uptrend"
      aria-valuemin={-100} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${value}${ready ? `, ${percent > 0 ? '+' : ''}${percent}` : ''}`}>
      {ready && <i style={{ left: `${(m.score + 1) * 50}%` }} />}
    </div>
    <div className="momentum-scale-ends" aria-hidden="true"><span>Down</span><span>Up</span></div>
    <p>{note}</p>
  </section>;
}
