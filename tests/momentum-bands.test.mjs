// The overview chart: live momentum per timeframe and the band layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveMomentum, momentumGradient, momentumFamily, momentumWord, bandLayout } from '../lib/momentum-bands.ts';
import { DEFAULT_PARAMETERS } from '../lib/strategy-config.ts';

const candles = (prices) => prices.map((close, i) => ({ openTime: i * 60000, closeTime: (i + 1) * 60000 - 1, open: close, high: close, low: close, close, volume: 1, closed: true }));
const ramp = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('momentum is +/- for steady rises and falls, near 0 for flat noise, null without history', () => {
  assert.ok(liveMomentum(candles(ramp(120, (i) => 100 + i)), DEFAULT_PARAMETERS) > 0.7);
  assert.ok(liveMomentum(candles(ramp(120, (i) => 300 - i)), DEFAULT_PARAMETERS) < -0.7);
  assert.ok(Math.abs(liveMomentum(candles(ramp(120, (i) => 100 + (i % 2))), DEFAULT_PARAMETERS)) < 0.3);
  assert.equal(liveMomentum(candles(ramp(10, (i) => i)), DEFAULT_PARAMETERS), null);
});

test('the forming candle moves momentum in real time', () => {
  const base = ramp(119, (i) => 100 + i);
  const up = liveMomentum(candles([...base, 230]), DEFAULT_PARAMETERS);
  const down = liveMomentum(candles([...base, 150]), DEFAULT_PARAMETERS);
  assert.ok(up > down);
});

test('colour families: green up, blue undecided, red down; stronger is brighter', () => {
  assert.equal(momentumFamily(0.8), 'up');
  assert.equal(momentumFamily(0.1), 'neutral');
  assert.equal(momentumFamily(-0.5), 'down');
  assert.equal(momentumFamily(null), 'none');
  const hue = (c) => Number(c.match(/^hsl\((\d+)/)[1]);
  const light = (c) => Number(c.match(/(\d+)%\)$/)[1]);
  assert.ok(hue(momentumGradient(0.9).bright) < 170);
  assert.ok(hue(momentumGradient(0).bright) > 215 && hue(momentumGradient(0).bright) < 240);
  assert.ok(hue(momentumGradient(-0.9).bright) > 330);
  assert.ok(light(momentumGradient(-1).bright) > light(momentumGradient(-0.3).bright));
  assert.ok(light(momentumGradient(-1).deep) < light(momentumGradient(-1).bright));
  assert.equal(momentumWord(0.8), 'Strong up');
  assert.equal(momentumWord(-0.1), 'Undecided');
});

test('bands: selected at the bottom, smaller timeframes above and further left', () => {
  const { bands, apex } = bandLayout('1h', { width: 700, height: 176 });
  assert.deepEqual(bands.map((b) => b.timeframe), ['1h', '30m', '15m', '5m', '1m']);
  assert.ok(bands[0].selected);
  for (let i = 1; i < bands.length; i++) {
    assert.ok(bands[i].top < bands[i - 1].top);
    assert.ok(bands[i].shoulder < bands[i - 1].shoulder);
  }
  assert.ok(bands.every((b) => b.top > 10 && b.shoulder < apex));
  assert.equal(bandLayout('1m', { width: 700, height: 176 }).bands.length, 1);
});
