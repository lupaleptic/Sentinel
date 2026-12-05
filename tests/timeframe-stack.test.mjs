// The overview chart's stacked layers: one per timeframe, sampled at the
// selected candles, coloured by each timeframe's trend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { timeframeStack, stackGeometry, readCandles, layerColour } from '../lib/timeframe-stack.ts';
import { DEFAULT_PARAMETERS } from '../lib/strategy-config.ts';

const HOUR = 3600000;
const END = Date.UTC(2026, 11, 5, 0);
function series(step, count, price = (i) => 100 + i) {
  const start = END - count * step;
  return Array.from({ length: count }, (_, i) => {
    const close = price(i);
    return { openTime: start + i * step, closeTime: start + (i + 1) * step - 1, open: close, high: close + 1, low: close - 1, close, volume: 1, closed: true };
  });
}

test('a steady rise reads as uptrend at full strength once settled', () => {
  const reads = readCandles(series(HOUR, 120), DEFAULT_PARAMETERS);
  assert.equal(reads[10], null);
  assert.equal(reads.at(-1).state, 'UPTREND');
  assert.ok(reads.at(-1).strength > 0.8);
});

test('layers stack largest first and leave out timeframes that cannot cover the window', () => {
  const s = { '1h': series(HOUR, 400), '4h': series(4 * HOUR, 400, (i) => 500 - i), '15m': series(HOUR / 4, 400) };
  const stack = timeframeStack(s, '4h', END - 4 * HOUR, 60, DEFAULT_PARAMETERS);
  assert.deepEqual(stack.layers.map((l) => l.timeframe), ['4h', '1h']);
  assert.equal(stack.layers[0].state.at(-1), 'DOWNTREND');
  assert.equal(stack.layers[1].state.at(-1), 'UPTREND');
  assert.ok(stack.layers.every((l) => l.strength.length === 60));
});

test('geometry keeps every layer inside the plot and labels apart', () => {
  const s = { '1h': series(HOUR, 400), '4h': series(4 * HOUR, 400), '12h': series(12 * HOUR, 400), '1d': series(24 * HOUR, 400) };
  const stack = timeframeStack(s, '1h', END - HOUR, 60, DEFAULT_PARAMETERS);
  const g = stackGeometry(stack, { x: 0, width: 600, top: 20, bottom: 156 });
  assert.equal(g.layers.length, 4);
  const ys = g.labels.map((l) => l.y);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i - 1] - ys[i] >= 10.9);
  assert.ok(ys.every((y) => y >= 20 && y <= 156));
});

test('colours: green up, red down, blue undecided; larger timeframes darker', () => {
  assert.match(layerColour('UPTREND', 0, 3), /^hsl\(150 /);
  assert.match(layerColour('DOWNTREND', 0, 3), /^hsl\(357 /);
  assert.match(layerColour('NO CONFIRMED TREND', 0, 3), /^hsl\(228 /);
  const light = (c) => Number(c.match(/(\d+)%\)$/)[1]);
  assert.ok(light(layerColour('UPTREND', 0, 3)) < light(layerColour('UPTREND', 2, 3)));
});
