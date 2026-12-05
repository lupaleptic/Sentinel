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
  const detail = `${note}${ready ? ` · score ${percent > 0 ? '+' : ''}${percent}` : ''}`;
  // One line: "Momentum: Building". The word takes the colour of the smaller
  // timeframes' direction; the details stay available on hover and to screen readers.
  return <section className={`momentum-scale ${stale ? 'is-stale' : ''}`} data-tone={ready ? m.tone : 'muted'} aria-label="Momentum" title={detail}>
    <p className="momentum-line"><span>Momentum:</span> <strong>{value}</strong><span className="sr-only"> ({detail})</span></p>
  </section>;
}
