// The overview line: one live point per timeframe, smallest on the left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { timeframeLine, liveReading } from '../lib/timeframe-line.ts';
import { DEFAULT_PARAMETERS } from '../lib/strategy-config.ts';

const candles = (prices) => prices.map((close, i) => ({ openTime: i * 60000, closeTime: (i + 1) * 60000 - 1, open: close, high: close, low: close, close, volume: 1, closed: i < prices.length - 1 }));
const ramp = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const down = candles(ramp(120, (i) => 300 - i)), up = candles(ramp(120, (i) => 100 + i));

test('live reading: rising is up and high, falling is down and low', () => {
  const u = liveReading(up, DEFAULT_PARAMETERS), d = liveReading(down, DEFAULT_PARAMETERS);
  assert.equal(u.state, 'UPTREND'); assert.ok(u.score > 0.7);
  assert.equal(d.state, 'DOWNTREND'); assert.ok(d.score < -0.7);
  assert.equal(liveReading(candles([1, 2, 3]), DEFAULT_PARAMETERS), null);
});

test('the open candle moves the reading in real time', () => {
  const base = ramp(119, (i) => 300 - i);
  assert.ok(liveReading(candles([...base, 400]), DEFAULT_PARAMETERS).score > liveReading(candles([...base, 150]), DEFAULT_PARAMETERS).score);
});

test('points run from the smallest timeframe to the selected one', () => {
  const line = timeframeLine({ '1h': down, '15m': down, '1m': up }, '1h', DEFAULT_PARAMETERS);
  assert.deepEqual(line.map((p) => p.timeframe), ['1m', '15m', '1h']);
  assert.deepEqual(line.map((p) => p.x), [0, 0.5, 1]);
  assert.equal(line[0].state, 'UPTREND');
  assert.equal(line[2].state, 'DOWNTREND');
  assert.ok(line[0].score > line[2].score, 'the 1-minute turning up lifts the left of the line');
  assert.equal(timeframeLine({ '1m': up }, '1h', DEFAULT_PARAMETERS), null);
  assert.equal(timeframeLine({ '1m': up }, '1m', DEFAULT_PARAMETERS).length, 1);
});
