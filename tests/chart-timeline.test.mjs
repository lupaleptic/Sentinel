import test from 'node:test';
import assert from 'node:assert/strict';
import { chartTimeline, stateName } from '../lib/chart-timeline.ts';

const H = 3600000, end = Date.UTC(2026, 11, 4, 10);
const ev = (confirmedAt, state, previousState) => ({ id: String(confirmedAt), symbol: 'BTCUSDT', interval: '1h', version: 'v', state, previousState, candleOpenTime: confirmedAt - H, confirmedAt, price: 100, observedAt: confirmedAt, source: 'observed', startsPerformance: state !== 'NO CONFIRMED TREND', endedEventId: null, endedPercentage: null });

test('each point carries its candle time and the confirmed state after it closed', () => {
  // 6 points opening end-5h..end; point i closes (confirms) at end-(4-i)h.
  const events = [ev(end - 3 * H, 'NO CONFIRMED TREND', 'UPTREND'), ev(end - 4 * H, 'UPTREND', 'DOWNTREND')];
  const t = chartTimeline(6, end, '1h', false, events, 'NO CONFIRMED TREND', null);
  assert.deepEqual(t.map(p => p.openTime), [5, 4, 3, 2, 1, 0].map(k => end - k * H));
  assert.deepEqual(t.map(p => p.state), ['UPTREND', 'NO CONFIRMED TREND', 'NO CONFIRMED TREND', 'NO CONFIRMED TREND', 'NO CONFIRMED TREND', 'NO CONFIRMED TREND']);
  assert.equal(t[0].change?.state, 'UPTREND');
  assert.equal(t[1].change?.state, 'NO CONFIRMED TREND');
  assert.equal(t[2].change, null);
});

test('points before the first recorded change use its previous state; before coverage they are unknown', () => {
  const events = [ev(end - H, 'DOWNTREND', 'NO CONFIRMED TREND')];
  assert.deepEqual(chartTimeline(4, end, '1h', false, events, 'DOWNTREND', null).map(p => p.state), ['NO CONFIRMED TREND', 'DOWNTREND', 'DOWNTREND', 'DOWNTREND']);
  assert.deepEqual(chartTimeline(4, end, '1h', false, events, 'DOWNTREND', end - H).map(p => p.state), [null, 'DOWNTREND', 'DOWNTREND', 'DOWNTREND']);
  assert.equal(stateName(null), 'Not recorded');
});

test('the forming candle is never given a confirmed state', () => {
  const t = chartTimeline(3, end, '1h', true, [], 'UPTREND', null);
  assert.equal(t[2].forming, true); assert.equal(t[2].state, null); assert.equal(t[1].state, 'UPTREND');
});
