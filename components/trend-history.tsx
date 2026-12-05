"use client";
import { useEffect, useState } from 'react';
import type { IndicatorState } from '../lib/signals';
import type { TrendEvent } from '../lib/trend-engine';
import { performancePeriods, performanceRunTime } from '../lib/performance-periods';
import { sharePrice, type PerformanceSnapshot } from '../lib/performance-share';
import { Dialog, Icon } from './primitives';

import {useRuntime} from './runtime-provider';

const label = (state: string) => state === 'UPTREND' ? 'Uptrend' : state === 'DOWNTREND' ? 'Downtrend' : 'No confirmed trend';
const date = (time: number) => new Date(time).toLocaleString(undefined, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
export function TrendHistory({ state, events, performance, onRefresh, recovered = false }: {
  state: IndicatorState; events: TrendEvent[]; performance: PerformanceSnapshot | null;
  onRefresh: () => Promise<unknown>; recovered?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState<number | null>(null);
  const periods = performancePeriods(events, useRuntime().strategy.version);
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [open]);
  async function refresh() {
    if (refreshing) return;
    setRefreshing(true); setError('');
    try { await onRefresh(); }
    catch { setError('History could not refresh. Please try again.'); }
    finally { setRefreshing(false); }
  }
  return <>
    <button type="button" className="movement-share-button movement-history-button" aria-label="Recent changes" title="Recent changes" aria-haspopup="dialog" onClick={() => { setOpen(true); void refresh(); }}>
      <Icon name="history" />
    </button>
    <Dialog open={open} onClose={() => setOpen(false)} title="Recent changes" className="trend-history-dialog">
      <div className="trend-history-panel">
        <div className="trend-history-refresh"><button type="button" className="text-button" disabled={refreshing} onClick={() => void refresh()}><Icon name="refresh" />{refreshing ? 'Refreshing…' : 'Refresh'}</button></div>
        {error && <p role="status">{error}</p>}
        {recovered && <p>Shared history is reconnecting. These changes were recovered from completed market data and may differ from the shared record.</p>}
        {periods.length ? <ol>{periods.map(({ start, end }) => {
          const current = performance?.eventId === start.id ? performance : null;
          const percentage = end ? end.endedPercentage : current ? Number.parseFloat(current.percentage) : null;
          const rounded = percentage != null && Number.isFinite(percentage) ? Number(percentage.toFixed(2)) : null;
          const tone = rounded == null || rounded === 0 ? 'neutral' : rounded > 0 ? 'positive' : 'negative';
          const runTime = performanceRunTime(start.confirmedAt, end?.confirmedAt ?? now);
          return <li key={start.id} className="trend-history-period">
            <strong className="trend-history-direction">{label(start.state)}</strong>
            <small className="trend-history-start-price">Start price: {sharePrice(start.price)} USDT</small>
            <span className="trend-history-change" data-tone={tone}>{rounded == null ? 'Updating price' : `${rounded.toFixed(2)}% price change`}</span>
            <time className="trend-history-started" dateTime={new Date(start.confirmedAt).toISOString()}>Started {date(start.confirmedAt)}</time>
            {end ? <time className="trend-history-ended" dateTime={new Date(end.confirmedAt).toISOString()}>Ended {date(end.confirmedAt)}</time> : <small className="trend-history-ended">Ongoing</small>}
            <small className="trend-history-runtime">Total run time: {runTime == null ? 'Updating' : `${runTime} hours`}</small>
          </li>;
        })}</ol> : <p>{state === 'UNAVAILABLE' ? 'History is unavailable. The connection will retry automatically.' : 'No confirmed trend starts in the available history yet.'}</p>}
      </div>
    </Dialog>
  </>;
}
