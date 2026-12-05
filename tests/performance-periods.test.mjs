import test from 'node:test';
import assert from 'node:assert/strict';
import { TREND_VERSION, createTrendMemory } from '../lib/trend-engine.ts';
import { performancePeriods, performanceRunTime, performanceHistoryEvents } from '../lib/performance-periods.ts';
import { recoverTrendHistory, replayTrendCandles, trendHistoryStart } from '../lib/trend-recovery.ts';

test('period run time counts total hours without wrapping after a day', () => {
  const start = Date.UTC(2026, 8, 6, 14);
  const end = Date.UTC(2026, 8, 8, 2);
  assert.equal(performanceRunTime(start, end), '36:00');
  assert.equal(performanceRunTime(start, start + 2 * 3600000 + 59999), '02:00');
  assert.equal(performanceRunTime(start, start + 61000), '00:01');
  assert.equal(performanceRunTime(start, start), '00:00');
  assert.equal(performanceRunTime(start, null), null);
  assert.equal(performanceRunTime(start, start - 1), null);
  assert.equal(performanceRunTime(start, NaN), null);
});

test('history attaches neutral endings to their own starts and keeps same-direction returns separate', () => {
  const event = (id, state, confirmedAt, extra = {}) => ({ id, state, confirmedAt, version: TREND_VERSION,
    startsPerformance: state !== 'NO CONFIRMED TREND', endedEventId: null, endedPercentage: null, ...extra });
  const up = event('up-original', 'UPTREND', 1, { price: 100 });
  const neutral = event('neutral', 'NO CONFIRMED TREND', 2, { price: 95, endedEventId: up.id, endedPercentage: -5 });
  const resume = event('up-return', 'UPTREND', 3, { price: 110 });
  const down = event('down', 'DOWNTREND', 4, { price: 120, endedEventId: resume.id, endedPercentage: 100 / 11 });
  const old = event('old', 'UPTREND', 0, { version: 'sentinel-2026-09-v4' });
  const events = [down, resume, neutral, up, old];
  assert.deepEqual(performancePeriods(events), [{ start: down, end: null }, { start: resume, end: down }, { start: up, end: neutral }]);
  assert.deepEqual(performanceHistoryEvents(events), [down, resume, neutral, up]);
  assert.deepEqual(performanceHistoryEvents(events, 1), [down]);
});

test('thirty history periods retain all their neutral closures after trimming', () => {
  const events = Array.from({ length: 40 }, (_, i) => {
    const start = { id: `start-${i}`, state: 'UPTREND', confirmedAt: i * 2, version: TREND_VERSION, startsPerformance: true, endedEventId: null };
    const end = { id: `end-${i}`, state: 'NO CONFIRMED TREND', confirmedAt: i * 2 + 1, version: TREND_VERSION, startsPerformance: false, endedEventId: start.id, endedPercentage: -1 };
    return [start, end];
  }).flat();
  const retained = performanceHistoryEvents(events);
  assert.equal(retained.length, 60);
  const periods = performancePeriods(retained);
  assert.equal(periods.length, 30);
  assert.ok(periods.every(({ start, end }) => end.endedEventId === start.id));
  assert.equal(periods.at(-1).start.id, 'start-10');
  assert.equal(performanceHistoryEvents(retained).length, 60);
});

test('recovery finds an older active start or the fresh confirmation after a neutral pause', async t => {
  const duration = 180000, base = 1788000120000, count = 8000;
  const now = base + count * duration;
  t.mock.method(Date, 'now', () => now);
  for (const pause of [false, true]) {
    const candles = Array.from({ length: count }, (_, i) => {
      const close = i < 1800 ? 500 - i * .02 : pause && i >= 2500 && i < 7800 ? 478 :
        pause && i >= 7800 ? 478 + (i - 7800) * .02 : 464 + (i - 1800) * .02;
      const openTime = base + i * duration;
      return { openTime, closeTime: openTime + duration - 1, open: close, high: close + .25, low: close - .25, close, closed: true };
    });
    let calls = 0;
    const fetcher = async input => {
      calls++;
      const url = new URL(input), from = Number(url.searchParams.get('startTime')), end = Number(url.searchParams.get('endTime'));
      return Response.json(candles.filter(c => c.openTime >= from && c.closeTime <= end).slice(0, 1000)
        .map(c => [c.openTime, String(c.open), String(c.high), String(c.low), String(c.close), '1', c.closeTime]));
    };
    const original = createTrendMemory();
    const initialFrom = trendHistoryStart(original, '3m', now);
    const result = await recoverTrendHistory(original, 'BTCUSDT', '3m', now, 0, fetcher);
    const expected = replayTrendCandles(createTrendMemory(), candles, 'BTCUSDT', '3m', now, 0, true);
    assert.equal(original.last, null, 'recovery never mutates the published checkpoint');
    assert.equal(result.memory.activeEvent.state, 'UPTREND');
    assert.ok(pause ? result.memory.activeEvent.confirmedAt >= base + 7800 * duration : result.memory.activeEvent.confirmedAt < initialFrom);
    assert.equal(result.memory.activeEvent.id, expected.memory.activeEvent.id);
    assert.equal(result.memory.activeEvent.price, expected.memory.activeEvent.price);
    if (!pause) assert.ok(calls > 4, 'an older page was actually fetched');
  }
});

test('recorded neutral-to-direction transitions are anchored, but warmup-only trends are not', () => {
  const duration = 180000;
  const candles = Array.from({ length: 800 }, (_, i) => {
    const price = i < 700 ? 100 : 100 + (i - 700);
    return { openTime: i * duration, closeTime: (i + 1) * duration - 1,
      open: price, high: price + .25, low: price - .25, close: price, closed: true };
  });
  const result = replayTrendCandles(createTrendMemory(), candles, 'BTCUSDT', '3m', 800 * duration);
  assert.equal(result.memory.state, 'UPTREND');
  assert.ok(result.memory.activeEvent.confirmedAt > 700 * duration);
  const rising = candles.map((c, i) => ({ ...c, open: 100 + i, close: 100 + i, high: 101 + i, low: 99 + i }));
  const unanchored = replayTrendCandles(createTrendMemory(), rising, 'BTCUSDT', '3m', 800 * duration);
  assert.equal(unanchored.memory.state, 'UPTREND');
  assert.equal(unanchored.memory.activeEvent, null);
  const fromBeginning = replayTrendCandles(createTrendMemory(), rising, 'BTCUSDT', '3m', 800 * duration, 0, true);
  assert.ok(fromBeginning.memory.activeEvent, 'actual listing history can establish the first direction');
});

test('a listing exactly on the initial history boundary retains its first valid activation', async t => {
  const duration = 3600000, now = 1788001200000, boundary = Math.floor(now / duration) * duration;
  t.mock.method(Date, 'now', () => now);
  const beginning = boundary - 800 * duration;
  const candles = Array.from({ length: 800 }, (_, i) => {
    const openTime = beginning + i * duration, close = 100 + i;
    return { openTime, closeTime: openTime + duration - 1, open: close, high: close + .25, low: close - .25, close, closed: true };
  });
  let emptyPages = 0;
  const fetcher = async input => {
    const url = new URL(input), from = Number(url.searchParams.get('startTime')), end = Number(url.searchParams.get('endTime'));
    const rows = candles.filter(c => c.openTime >= from && c.closeTime <= end).slice(0, 1000);
    if (!rows.length) emptyPages++;
    return Response.json(rows.map(c => [c.openTime, String(c.open), String(c.high), String(c.low), String(c.close), '1', c.closeTime]));
  };
  const result = await recoverTrendHistory(createTrendMemory(), 'BTCUSDT', '1h', now, 0, fetcher);
  assert.equal(emptyPages, 1);
  assert.equal(result.memory.activeEvent.confirmedAt, beginning + 80 * duration);
  assert.equal(result.memory.activeEvent.price, 179);
});
