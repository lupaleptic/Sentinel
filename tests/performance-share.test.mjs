import test from "node:test";
import assert from "node:assert/strict";
import { PAIRS, TF_LABEL } from "../lib/config.ts";
import { TREND_VERSION } from "../lib/trend-engine.ts";
import { performanceSnapshot, performanceShareText, socialShareUrl, SENTINEL_SHARE_URL } from "../lib/performance-share.ts";

function input(symbol = "BTCUSDT", timeframe = "1h") {
  return {
    symbol, timeframe, state: "DOWNTREND", price: 90, now: 1788742800000, sampledAt: 1788742800000, stale: false,
    transition: { phase: "closed", openTime: 1788740000000 },
    recording: { status: "ready", reference: {
      symbol, interval: timeframe, candleOpenTime: 1788566400000,
      recordedAt: 1788566400000, price: 100, source: "confirmed-close",
      eventId: `${TREND_VERSION}:${symbol}:${timeframe}:1788566400000`,
      version: TREND_VERSION, state: "DOWNTREND", recovered: false,
    } },
  };
}

test("every market and timeframe exports its own signed movement, independent of trend direction", () => {
  for (const { symbol } of PAIRS) for (const timeframe of Object.keys(TF_LABEL)) {
    for (const state of ["UPTREND", "DOWNTREND"]) {
      const data = { ...input(symbol, timeframe), state };
      data.recording.reference.state = state;
      assert.equal(performanceSnapshot(data).percentage, "-10.00%");
      assert.equal(performanceSnapshot(data).tone, "negative");
      assert.equal(performanceSnapshot(data).symbol, symbol);
      assert.equal(performanceSnapshot(data).timeframe, timeframe);
      assert.equal(performanceSnapshot({ ...data, price: 110 }).percentage, "+10.00%");
      assert.equal(performanceSnapshot({ ...data, price: 110 }).tone, "positive");
      const zero = performanceSnapshot({ ...data, price: 99.9999 });
      assert.equal(zero.percentage, "0.00%");
      assert.equal(zero.tone, "neutral");
    }
  }
});

test("unavailable, stale, mismatched and missing references cannot be shared as results", () => {
  const data = input();
  for (const overrides of [
    { state: "UNAVAILABLE" }, { stale: true }, { recording: null },
    { symbol: "ETHUSDT" }, { timeframe: "4h" }, { price: 0 }, { price: NaN },
    { price: Infinity }, { now: NaN }, { now: data.recording.reference.recordedAt - 1 },
    { sampledAt: data.recording.reference.recordedAt - 1 }, { sampledAt: undefined }, { sampledAt: NaN },
    { state: "UPTREND" },
  ]) assert.equal(performanceSnapshot({ ...data, ...overrides }), null);
  assert.ok(performanceSnapshot({ ...data, transition: {
    phase: "live", openTime: 1788740000000,
  } }));
  for (const source of ["live", "candle-close"]) {
    assert.equal(performanceSnapshot({ ...data, recording: { ...data.recording,
      reference: { ...data.recording.reference, source } } }), null);
  }
  assert.equal(performanceSnapshot({ ...data, recording: { ...data.recording,
    reference: { ...data.recording.reference, version: "old" } } }), null);
});

test("all markets and timeframes stop live performance and sharing during neutral", () => {
  for (const { symbol } of PAIRS) for (const timeframe of Object.keys(TF_LABEL)) {
    for (const direction of ['UPTREND', 'DOWNTREND']) {
      const data = input(symbol, timeframe);
      data.state = direction;
      data.recording.reference.state = direction;
      const before = performanceSnapshot(data);
      assert.ok(before);
      const neutral = { ...data, state: 'NO CONFIRMED TREND' };
      assert.equal(performanceSnapshot(neutral), null, 'even a retained reference cannot remain shareable');
      assert.equal(performanceSnapshot({ ...neutral, price: 110, now: data.now + 60000, sampledAt: data.now + 60000 }), null);
      assert.equal(performanceSnapshot({ ...neutral, recording: { status: 'ready', reference: null } }), null);
      const restarted = { ...data, price: 110, now: data.now + 60000, sampledAt: data.now + 60000,
        recording: { status: 'ready', reference: { ...data.recording.reference, price: 110, recordedAt: data.now + 60000, eventId: 'fresh-confirmation' } } };
      const next = performanceSnapshot(restarted);
      assert.equal(next.percentage, '0.00%');
      assert.equal(next.elapsed, '00:00:00');
      assert.notEqual(next.eventId, before.eventId);
    }
  }
});

test("a captured card remains unchanged when the live feed advances", () => {
  const data = input();
  data.recording.reference.recovered = true;
  const snapshot = performanceSnapshot(data);
  const text = performanceShareText(snapshot);
  data.recording.reference.price = 250;
  data.price = 120;
  data.now += 3600000;
  assert.equal(snapshot.referencePrice, 100);
  assert.equal(snapshot.price, 90);
  assert.equal(snapshot.percentage, "-10.00%");
  assert.equal(snapshot.elapsed, "49:00:00");
  assert.equal(performanceShareText(snapshot), text);
  assert.match(text, /Recovered from completed candles/);
  assert.match(text, /100.00 → 90.00 USDT/);
  assert.match(text, /UTC/);
  assert.match(text, /not a trade return/);
  assert.ok(Object.isFrozen(snapshot));
});

test("tiny prices keep a signed percentage and social links encode text safely", () => {
  const data = input("DOGSUSDT", "1m");
  data.recording.reference.price = 0.00004263;
  data.price = 0.000041;
  const snapshot = performanceSnapshot(data);
  assert.equal(snapshot.percentage, "-3.82%");
  const text = performanceShareText(snapshot) + "\nA&B #signal";
  for (const target of ["x", "telegram"]) {
    const url = new URL(socialShareUrl(target, text));
    assert.equal(url.searchParams.get("text"), text);
    assert.equal(url.searchParams.get("url"), SENTINEL_SHARE_URL);
    assert.equal([...url.searchParams].length, 2);
    assert.equal(url.protocol, "https:");
  }
});

test("recovered direct results retain their provenance when shared", () => {
  const data = input();
  data.recording.reference.direct = true;
  data.recording.reference.recovered = true;
  const snapshot = performanceSnapshot(data);
  assert.equal(snapshot.direct, true);
  assert.match(performanceShareText(snapshot), /Recovered reading; shared history unavailable/);
  assert.equal(snapshot.percentage, '-10.00%');
});
