// The engine must match an independent, whole-series implementation of the
// rule: EMA 5 vs SMA 20 (Bollinger middle) and MACD line (EMA 5 - EMA 24) vs 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceClosed, createTrendMemory } from '../lib/trend-engine.ts';
import { DEFAULT_PARAMETERS, DEFAULT_VERSION, validateParameters } from '../lib/strategy-config.ts';

function emaSeries(values, length) {
  const k = 2 / (length + 1), out = [];
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)));
  return out;
}
function smaAt(values, i, length) {
  if (i + 1 < length) return NaN;
  let sum = 0;
  for (let j = i - length + 1; j <= i; j++) sum += values[j];
  return sum / length;
}
function referenceStates(closes, p = DEFAULT_PARAMETERS) {
  const e = emaSeries(closes, p.emaLength), f = emaSeries(closes, p.macdFast), s = emaSeries(closes, p.macdSlow);
  return closes.map((_, i) => {
    if (i + 1 < p.warmup) return 'NO CONFIRMED TREND';
    const basis = smaAt(closes, i, p.bbLength), macd = f[i] - s[i];
    if (e[i] > basis && macd > 0) return 'UPTREND';
    if (e[i] < basis && macd < 0) return 'DOWNTREND';
    return 'NO CONFIRMED TREND';
  });
}

for (const scale of [1, 0.00001, 50000]) test(`engine matches the reference rule at price scale ${scale}`, () => {
  const closes = Array.from({ length: 1500 }, (_, i) => (200 + 20 * Math.sin(i / 13) + 6 * Math.sin(i / 3.1) + i * .003) * scale);
  const expected = referenceStates(closes);
  const memory = createTrendMemory();
  let previous = closes[0], changes = 0;
  closes.forEach((close, i) => {
    const openTime = 1788000000000 + i * 180000;
    const c = { openTime, closeTime: openTime + 179999, open: previous, high: Math.max(close, previous), low: Math.min(close, previous), close, closed: true };
    if (advanceClosed(memory, c, 'BTCUSDT', '3m', c.closeTime + 2)) changes++;
    assert.equal(memory.state, expected[i], `candle ${i}`);
    previous = close;
  });
  assert.ok(changes > 20);
  assert.equal(new Set(expected).size, 3, 'all three states occur');
});

test('default settings are the published rule and validation rejects bad settings', () => {
  assert.deepEqual({ ...DEFAULT_PARAMETERS }, { emaLength: 5, bbLength: 20, macdFast: 5, macdSlow: 24, warmup: 80 });
  assert.equal(DEFAULT_VERSION, 'sentinel-2026-12-ema-bb-macd-v1');
  assert.deepEqual(validateParameters({ ...DEFAULT_PARAMETERS }), DEFAULT_PARAMETERS);
  assert.throws(() => validateParameters({ ...DEFAULT_PARAMETERS, macdFast: 24, macdSlow: 24 }), /shorter/);
  assert.throws(() => validateParameters({ ...DEFAULT_PARAMETERS, emaLength: 2.5 }), /whole number/);
  assert.throws(() => validateParameters({ ...DEFAULT_PARAMETERS, warmup: 30 }), /minimum completed candles/);
  assert.throws(() => validateParameters({ ...DEFAULT_PARAMETERS, useRsi: true }), /incomplete/);
});
