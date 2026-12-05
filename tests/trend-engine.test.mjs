import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceClosed, createTrendMemory, decideTrend, previewTrend, NEUTRAL } from '../lib/trend-engine.ts';

const minute = 180000;
const base = 1788000000000;
function candle(i, close, previous = close, width = .25) {
  return { openTime: base + i * minute, closeTime: base + (i + 1) * minute - 1,
    open: previous, high: Math.max(close, previous) + width,
    low: Math.min(close, previous) - width, close, closed: true };
}
function waves(length = 1800) {
  const closes = Array.from({ length }, (_, i) => 100 + 20 * Math.sin(i * Math.PI / 40) + 2 * Math.sin(i * Math.PI / 7));
  return closes.map((v, i) => candle(i, v, closes[i - 1] ?? v));
}
function run(candles, memory = createTrendMemory(), offset = 0) {
  const events = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const event = advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2, offset + i >= 400);
    if (event) events.push(event);
  }
  return { memory, events };
}

test('checkpoint recovery produces exactly the same readings, episodes and prices as uninterrupted processing', () => {
  const candles = waves();
  const expected = run(candles);
  assert.ok(expected.events.length > 20);
  for (const split of [5, 14, 17, 27, 79, 400, 401, 650, 1300]) {
    const first = run(candles.slice(0, split));
    const resumed = run(candles.slice(split), JSON.parse(JSON.stringify(first.memory)), split);
    assert.deepEqual(resumed.memory, expected.memory, `checkpoint ${split}`);
    assert.deepEqual([...first.events, ...resumed.events], expected.events);
  }
});

test('live previews cannot mutate the confirmed reading, history or reference', () => {
  const closed = Array.from({ length: 99 }, (_, i) => candle(i, 200 - i, 200 - i, 1));
  const memory = createTrendMemory();
  for (const c of closed) advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2);
  assert.equal(memory.state, 'DOWNTREND');
  const saved = structuredClone(memory);
  const open = { ...candle(99, 400, 101, 1), low: 100, closed: false };
  const preview = previewTrend(memory, open, '3m');
  assert.ok(preview);
  assert.notEqual(preview.state, memory.state);
  assert.deepEqual(memory, saved);
  assert.equal(previewTrend(memory, { ...open, openTime: open.openTime + minute }, '3m'), null);
  const resolved = { ...open, high: 401, low: 99, close: 100, closed: true };
  const event = advanceClosed(memory, resolved, 'BTCUSDT', '3m', resolved.closeTime + 2);
  if (event) assert.equal(event.price, 100);
  assert.notEqual(memory.activeEvent?.price, 400);
  assert.equal(saved.activeEvent.price, 121);
});

test('each period closes on its first state change and keeps its original reference', () => {
  const { events } = run(waves());
  const starts = new Map();
  let active = null;
  for (const event of events) {
    assert.equal(event.confirmedAt, event.candleOpenTime + minute);
    assert.equal(event.endedEventId, active?.id ?? null);
    if (active) {
      assert.equal(event.endedPercentage, (event.price - active.price) / active.price * 100);
      assert.equal(starts.get(event.endedEventId), active);
    } else assert.equal(event.endedPercentage, null);
    assert.equal(event.startsPerformance, event.state !== NEUTRAL);
    active = event.startsPerformance ? event : null;
    if (active) starts.set(active.id, active);
  }
  assert.equal(new Set(events.map(e => e.id)).size, events.length);
  const memory = createTrendMemory();
  for (const c of waves(80)) advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 180000, false);
  assert.equal(memory.activeEvent, null, 'warmup never invents an earlier confirmation');
});

test('neutral ends performance once and either direction starts afresh after a reload', () => {
  for (const sign of [1, -1]) for (const nextSign of [sign, -sign]) {
    const closes = [
      ...Array.from({ length: 100 }, (_, i) => 500 + sign * i),
      ...Array(100).fill(500 + sign * 99),
      ...Array.from({ length: 100 }, (_, i) => 500 + sign * 99 + nextSign * (i + 1)),
    ];
    const candles = closes.map((price, i) => candle(i, price, closes[i - 1] ?? price));
    const memory = createTrendMemory();
    for (const c of candles.slice(0, 100)) advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2);
    const first = structuredClone(memory.activeEvent);
    assert.equal(first.state, sign > 0 ? 'UPTREND' : 'DOWNTREND');
    let neutralEvent;
    for (const c of candles.slice(100, 200)) {
      const event = advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2);
      if (event) {
        assert.equal(neutralEvent, undefined, 'the completed result is recorded only once');
        neutralEvent = structuredClone(event);
      }
      if (neutralEvent) assert.equal(memory.activeEvent, null);
      else assert.deepEqual(memory.activeEvent, first);
    }
    assert.equal(memory.state, NEUTRAL);
    assert.equal(neutralEvent.state, NEUTRAL);
    assert.equal(neutralEvent.startsPerformance, false);
    assert.equal(neutralEvent.endedEventId, first.id);
    assert.equal(neutralEvent.endedPercentage, (neutralEvent.price - first.price) / first.price * 100);
    const restored = JSON.parse(JSON.stringify(memory));
    let nextTrend;
    for (const c of candles.slice(200)) {
      const event = advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2);
      assert.deepEqual(advanceClosed(restored, c, 'BTCUSDT', '3m', c.closeTime + 2), event);
      if (!nextTrend && event && event.state !== NEUTRAL) nextTrend = event;
    }
    assert.deepEqual(restored, memory, 'reloading during neutral preserves the completed result');
    assert.equal(nextTrend.state, nextSign > 0 ? 'UPTREND' : 'DOWNTREND');
    assert.equal(nextTrend.startsPerformance, true);
    assert.equal(nextTrend.endedEventId, null, 'the previous period already ended at neutral');
    assert.equal(nextTrend.endedPercentage, null);
    assert.notEqual(nextTrend.id, first.id);
    assert.ok(nextTrend.confirmedAt > neutralEvent.confirmedAt);
    assert.equal(memory.activeEvent.id, nextTrend.id);
    assert.equal(memory.activeEvent.price, nextTrend.price);
  }
});

test('a direct reversal closes and starts periods at the same completed candle', () => {
  for (const sign of [1, -1]) {
  const memory = createTrendMemory();
  for (let i = 0; i < 100; i++) {
    const c = candle(i, 100 + sign * i * .1);
    advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2);
  }
  const first = structuredClone(memory.activeEvent);
  const c = candle(100, sign > 0 ? 1 : 200, memory.last.close);
  const event = advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2);
  assert.equal(event.state, sign > 0 ? 'DOWNTREND' : 'UPTREND');
  assert.equal(event.startsPerformance, true);
  assert.equal(event.endedEventId, first.id);
  assert.equal(event.endedPercentage, (c.close - first.price) / first.price * 100);
  assert.equal(memory.activeEvent.id, event.id);
  assert.equal(memory.activeEvent.price, c.close);
  assert.equal(memory.activeEvent.confirmedAt, c.closeTime + 1);
  }
});

test('a provisional neutral preview cannot end a confirmed performance period', () => {
  const memory = createTrendMemory();
  for (let i = 0; i < 100; i++) {
    const c = candle(i, 100 + i * .1);
    advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2);
  }
  const saved = structuredClone(memory);
  const open = { ...candle(100, 107, memory.last.close), closed: false };
  assert.equal(previewTrend(memory, open, '3m').state, NEUTRAL);
  assert.deepEqual(memory, saved);
  const closed = { ...open, closed: true, close: 110, high: 111 };
  assert.equal(advanceClosed(memory, closed, 'BTCUSDT', '3m', closed.closeTime + 2), null);
  assert.deepEqual(memory.activeEvent, saved.activeEvent);
});

test('an initial neutral period never invents a performance starting point', () => {
  const memory = createTrendMemory();
  for (let i = 0; i < 150; i++) {
    const c = candle(i, 100, 100, 0);
    assert.equal(advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2), null);
    assert.equal(memory.activeEvent, null);
  }
  assert.equal(memory.state, NEUTRAL);
});

test('invalid, repeated, missing and unfinished candles cannot alter a saved checkpoint', () => {
  const memory = run(waves(100)).memory;
  const saved = structuredClone(memory);
  const next = waves(102)[100];
  for (const bad of [memory.last, { ...next, closed: false }, { ...next, close: NaN }, waves(102)[101]]) {
    assert.throws(() => advanceClosed(memory, bad, 'BTCUSDT', '3m', base + 200 * minute));
    assert.deepEqual(memory, saved);
  }
  assert.throws(() => advanceClosed(memory, next, 'BTCUSDT', '3m', next.closeTime));
  assert.deepEqual(memory, saved);
});

test('the rule needs both checks: EMA vs BB middle and MACD line vs zero', () => {
  const r = (emaValue, basisValue, macdValue, ready = true) => ({ ready, emaValue, basisValue, macdValue, macdLine: [] });
  assert.equal(decideTrend(r(101, 100, 0.5)), 'UPTREND');
  assert.equal(decideTrend(r(99, 100, -0.5)), 'DOWNTREND');
  assert.equal(decideTrend(r(99, 100, 0.5)), NEUTRAL);
  assert.equal(decideTrend(r(101, 100, -0.5)), NEUTRAL);
  assert.equal(decideTrend(r(100, 100, 0.5)), NEUTRAL, 'touching the middle line is not above it');
  assert.equal(decideTrend(r(101, 100, 0)), NEUTRAL, 'MACD at zero is not above it');
  assert.equal(decideTrend(r(101, 100, 0.5, false)), NEUTRAL, 'warm-up');
});
