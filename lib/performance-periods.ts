import { TREND_VERSION, type TrendEvent } from './trend-engine.ts';

// Total elapsed hours and minutes between confirmation and its recorded end.
export function performanceRunTime(startedAt: number, endedAt: number | null): string | null {
  if (endedAt == null || !Number.isFinite(startedAt) || !Number.isFinite(endedAt) || endedAt < startedAt) return null;
  const minutes = Math.floor((endedAt - startedAt) / 60000);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

// Completed performance belongs to its original activation, not the newer row
// that supplied its closing price. Neutral changes never become period rows.
export function performancePeriods(events: TrendEvent[], version = TREND_VERSION) {
  const starts = events.filter(event => event.version === version && event.startsPerformance &&
    (event.state === 'UPTREND' || event.state === 'DOWNTREND'))
    .sort((a, b) => b.confirmedAt - a.confirmedAt);
  const endings = new Map(events.filter(event => event.version === version && event.endedEventId)
    .map(event => [event.endedEventId!, event]));
  return starts.map(start => ({ start, end: endings.get(start.id) ?? null }));
}

// Keep each visible start together with its closure, even when neutral ends it.
export function performanceHistoryEvents(events: TrendEvent[], limit = 30, version = TREND_VERSION): TrendEvent[] {
  const retained = new Map<string, TrendEvent>();
  for (const { start, end } of performancePeriods(events, version).slice(0, limit)) {
    retained.set(start.id, start);
    if (end) retained.set(end.id, end);
  }
  return [...retained.values()].sort((a, b) => b.confirmedAt - a.confirmedAt);
}
