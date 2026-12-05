// The overview line zooms in towards now: selected timeframe first, smaller
// timeframes after it, the live 1-minute tail last.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cascadeLines, SELECTED_CANDLES, ZOOM_CANDLES } from '../lib/cascade-lines.ts';
import { DEFAULT_PARAMETERS } from '../lib/strategy-config.ts';

const MIN = 60000, NOW = Date.UTC(2026, 11, 5, 12, 0);
function series(step, price, count = 400) {
  // The last candle is open (forming), like a live feed.
  return Array.from({ length: count }, (_, i) => {
    const openTime = Math.floor(NOW / step) * step - (count - 1 - i) * step, close = price(openTime);
    return { openTime, closeTime: openTime + step - 1, open: close, high: close, low: close, close, volume: 1, closed: i < count - 1 };
  });
}
const falling = (t) => 1000 - (t - (NOW - 400 * 60 * MIN)) / MIN * 0.01;

test('zones run from the selected timeframe down to the smallest, left to right', () => {
  const s = { '1h': series(60 * MIN, falling), '15m': series(15 * MIN, falling), '1m': series(MIN, falling) };
  const c = cascadeLines(s, '1h', DEFAULT_PARAMETERS);
  assert.deepEqual(c.zones.map((z) => z.timeframe), ['1h', '15m', '1m']);
  assert.equal(c.points[0].x, 0);
  assert.equal(c.points.at(-1).x, 1);
  assert.ok(c.points.every((p, i) => i === 0 || p.x > c.points[i - 1].x));
  assert.equal(c.points.at(-1).timeframe, '1m');
  assert.ok(c.points.at(-1).forming, 'the tail includes the open 1-minute candle');
  assert.ok(c.points.filter((p) => p.timeframe === '1h').every((p) => !p.forming));
  assert.ok(c.points.filter((p) => p.timeframe === '1m').length >= ZOOM_CANDLES);
  assert.ok(c.points.filter((p) => p.timeframe === '1h').length <= SELECTED_CANDLES);
});

test('a small timeframe turning up shows at the tail first', () => {
  const turn = NOW - 20 * MIN;
  const vee = (t) => t < turn ? 1000 - (t - (NOW - 400 * 60 * MIN)) / MIN * 0.01 : 1000 - (turn - (NOW - 400 * 60 * MIN)) / MIN * 0.01 + (t - turn) / MIN * 2;
  const s = { '1h': series(60 * MIN, vee), '1m': series(MIN, vee) };
  const c = cascadeLines(s, '1h', DEFAULT_PARAMETERS);
  assert.equal(c.points.find((p) => p.timeframe === '1h').state, 'DOWNTREND');
  assert.equal(c.points.at(-1).state, 'UPTREND');
});

test('without the selected timeframe there is no line; alone it fills the width', () => {
  assert.equal(cascadeLines({ '1m': series(MIN, falling) }, '1h', DEFAULT_PARAMETERS), null);
  const c = cascadeLines({ '1m': series(MIN, falling) }, '1m', DEFAULT_PARAMETERS);
  assert.deepEqual(c.zones.map((z) => z.timeframe), ['1m']);
});
