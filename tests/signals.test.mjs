import test from "node:test";
import assert from "node:assert/strict";
import { direction } from "../lib/signals.ts";
void direction;
import {
  parseKlines,
  validateMarketData,
  mergeCandle,
  lastTransitionClose,
} from "../lib/market-data.ts";
import { INTERVAL_MS, PAIRS } from "../lib/config.ts";
const almost = (actual, expected, tolerance = 1e-9) =>
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `${actual} != ${expected}`,
  );
const series = (n = 100) => Array.from({ length: n }, (_, i) => 100 + i);
const candle = (i, closed = true) => ({
  openTime: i * 60000,
  closeTime: (i + 1) * 60000 - 1,
  open: 100,
  high: 102,
  low: 99,
  close: 101,
  closed,
});

test("closure timestamp belongs to the resolved transition, not an ordinary later candle", () => {
  const candles = Array.from({ length: 100 }, (_, i) => candle(i, i < 99));
  const data = {
    symbol: "BTCUSDT",
    interval: "1m",
    candles,
    fetchedAt: 99.5 * 60000,
  };
  const values = candles.map((_, i) => (i < 90 ? -1 : 1));
  assert.equal(lastTransitionClose(data, values), 91 * 60000);
  values[99] = -1; // This new crossing is still open.
  assert.equal(lastTransitionClose(data, values), 91 * 60000);
  candles[99].closed = true;
  assert.equal(lastTransitionClose(data, values), 100 * 60000);
});
test("saved reversals preserve closure time and references from other markets cannot supply it", () => {
  const candles = Array.from({ length: 100 }, (_, i) => candle(i, i < 99));
  const data = {
    symbol: "BTCUSDT",
    interval: "1m",
    candles,
    fetchedAt: 99.5 * 60000,
  };
  const values = candles.map(() => 1);
  const reference = {
    symbol: "BTCUSDT",
    interval: "1m",
    candleOpenTime: 95 * 60000,
    recordedAt: 95.5 * 60000,
    price: 100,
  };
  assert.equal(lastTransitionClose(data, values), null);
  assert.equal(lastTransitionClose(data, values, reference), 96 * 60000);
  assert.equal(
    lastTransitionClose(data, values, { ...reference, symbol: "TONUSDT" }),
    null,
  );
  assert.equal(
    lastTransitionClose(data, values, {
      ...reference,
      candleOpenTime: 99 * 60000,
    }),
    null,
  );
});
test("stream updates preserve closure, reject gaps and do not overwrite history with older bars", () => {
  const h = [candle(0), candle(1, false)];
  assert.equal(mergeCandle(h, candle(3), "1m"), null);
  assert.equal(mergeCandle(h, candle(2, false), "1m"), null);
  const closed = mergeCandle(h, candle(1), "1m");
  assert.equal(mergeCandle(closed, candle(1, false), "1m"), closed);
  assert.equal(mergeCandle(closed, candle(0), "1m"), closed);
  assert.equal(mergeCandle(closed, candle(2, false), "1m").length, 3);
});
function rows(tf = "1m") {
  return Array.from({ length: 100 }, (_, i) => [
    i * INTERVAL_MS[tf],
    "100",
    "102",
    "99",
    "101",
    "12",
    (i + 1) * INTERVAL_MS[tf] - 1,
  ]);
}
test("all supported timeframes preserve real candle timestamps", () => {
  for (const tf of Object.keys(INTERVAL_MS)) {
    const data = parseKlines(rows(tf), "BTCUSDT", tf, 99.5 * INTERVAL_MS[tf]);
    assert.equal(data.candles.at(-1).closed, false);
    assert.equal(data.candles.at(-2).closed, true);
    assert.equal(data.candles.at(-1).closeTime, 100 * INTERVAL_MS[tf] - 1);
  }
});
test("payload validation rejects malformed, missing, unordered and mismatched market data", () => {
  const now = 99.5 * 60000;
  for (const mutate of [
    (r) => (r[0][4] = null),
    (r) => (r[0][2] = 98),
    (r) => (r[20][0] += 60000),
    (r) => (r[0][4] = ""),
    (r) => r.splice(20, 1),
  ]) {
    const r = rows();
    mutate(r);
    assert.throws(() => parseKlines(r, "BTCUSDT", "1m", now));
  }
  const data = parseKlines(rows(), "BTCUSDT", "1m", now);
  assert.throws(() => validateMarketData(data, "ETHUSDT", "1m"));
  assert.throws(() => validateMarketData(data, "BTCUSDT", "1h"));
  assert.throws(() => validateMarketData({ ...data, marketSource: 'binance-usdm-perpetual-v1' }, "BTCUSDT", "1m"));
  assert.equal(validateMarketData(data, "BTCUSDT", "1m"), data);
  assert.throws(() => parseKlines(rows(), "BTCUSDT", "1m", 200 * 60000));
});
test("DOGS and TON remain in the market universe", () => {
  assert.ok(PAIRS.some((p) => p.symbol === "DOGSUSDT"));
  assert.ok(PAIRS.some((p) => p.symbol === "TONUSDT"));
});

// A zero-activity day is a valid part of a complete baseline.
import { socialMetrics } from "../lib/social-data.ts";
test("social baseline uses exactly 30 completed days, includes zeroes and ignores array ordering", () => {
  const now = 100.5 * 86400;
  const history = Array.from({ length: 30 }, (_, i) => ({
    time: (70 + i) * 86400,
    posts_active: i === 0 ? 0 : 100,
  }));
  const result = socialMetrics(
    { num_posts: 290, sentiment: 42 },
    [...history].reverse(),
    now,
  );
  almost(result.baselineMentions, 2900 / 30);
  almost(result.activityRatio, 3);
  assert.throws(() =>
    socialMetrics({ num_posts: 290, sentiment: 42 }, history.slice(1), now),
  );
  assert.throws(() =>
    socialMetrics(
      { num_posts: 290, sentiment: 42 },
      [...history, history[0]],
      now,
    ),
  );
  for (const current of [
    { num_posts: null, sentiment: 42 },
    { interactions_24h: 500, sentiment: 42 },
    { num_posts: 290, sentiment: 101 },
  ])
    assert.throws(() => socialMetrics(current, history, now));
});
