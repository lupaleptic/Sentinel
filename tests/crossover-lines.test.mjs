import test from 'node:test';
import assert from 'node:assert/strict';
import { crossoverLines, smoothPath } from '../lib/crossover-lines.ts';

const H = 3600000;
const candles = Array.from({ length: 200 }, (_, i) => {
  const close = 100 + 10 * Math.sin(i / 7) + i * 0.05;
  return { openTime: i * H, closeTime: (i + 1) * H - 1, open: close, high: close + 1, low: close - 1, close, closed: true };
});

test('EMA and SMA match a direct calculation for the plotted window', () => {
  const end = 150, lines = crossoverLines(candles, end * H, 60, 5, 20);
  assert.equal(lines.ema.length, 60);
  let ema = candles[0].close;
  const emas = candles.slice(0, end + 1).map((c, i) => (ema = i ? c.close * (2 / 6) + ema * (4 / 6) : c.close));
  for (let k = 0; k < 60; k++) {
    const i = end - 59 + k;
    const sma = candles.slice(i - 19, i + 1).reduce((a, c) => a + c.close, 0) / 20;
    assert.ok(Math.abs(lines.ema[k] - emas[i]) < 1e-9);
    assert.ok(Math.abs(lines.basis[k] - sma) < 1e-9);
  }
});

test('the window ends at the requested candle, even when later candles are loaded', () => {
  const a = crossoverLines(candles, 120 * H, 60, 5, 20), b = crossoverLines(candles.slice(0, 121), 120 * H, 60, 5, 20);
  assert.deepEqual(a, b);
});

test('too little history gives no lines instead of a partial average', () => {
  assert.equal(crossoverLines(candles, 70 * H, 60, 5, 20), null);
  assert.equal(crossoverLines(candles, 999 * H, 60, 5, 20), null);
  assert.equal(crossoverLines(candles, null, 60, 5, 20), null);
});

test('the smooth path passes through every point and stays within each segment', () => {
  const pts = [[0, 10], [10, 50], [20, 20], [30, 20], [40, 90]];
  const d = smoothPath(pts);
  for (const [x, y] of pts) assert.ok(d.includes(`${x},${y}`));
  const ys = [...d.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(Math.min(...ys) >= 10 && Math.max(...ys) <= 90, 'no overshoot');
});
