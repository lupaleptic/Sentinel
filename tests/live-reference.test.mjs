import test from "node:test";
import assert from "node:assert/strict";
import {
  priceMovement,
  elapsedSince,
  readRecording,
} from "../lib/live-reference.ts";
import { INTERVAL_MS } from "../lib/config.ts";

test("actual price movement is signed consistently, scales to tiny prices and uses each timeframe's reference", () => {
  assert.equal(priceMovement(110, 100), 10);
  assert.equal(priceMovement(110, 125), -12);
  assert.equal(priceMovement(100, 100), 0);
  assert.ok(Math.abs(priceMovement(0.00011, 0.0001) - 10) < 1e-10);
  for (const invalid of [0, -1, NaN, Infinity]) {
    assert.equal(priceMovement(invalid, 100), null);
    assert.equal(priceMovement(100, invalid), null);
  }
  assert.equal(elapsedSince(1000, 1000 + 49 * 3600000 + 61000), "49:01:01");
  assert.equal(elapsedSince(2000, 1000), "00:00:00");
});

test("missing, wrong-market and invalid saved references never display a fabricated zero percent", () => {
  const reference = { symbol: "BTCUSDT", interval: "1h", candleOpenTime: 99 * INTERVAL_MS["1h"], recordedAt: 99.5 * INTERVAL_MS["1h"], price: 400 };
  const payload = { status: "ready", reference };
  assert.deepEqual(readRecording(payload, "BTCUSDT", "1h"), payload);
  assert.equal(readRecording(payload, "ETHUSDT", "1h").status, "unavailable");
  assert.equal(readRecording(payload, "BTCUSDT", "4h").status, "unavailable");
  for (const r of [
    undefined,
    { status: "ready", reference: { ...reference, price: 0 } },
    { status: "ready", reference: { ...reference, recordedAt: 0 } },
  ]) {
    assert.equal(readRecording(r, "BTCUSDT", "1h").status, "unavailable");
  }
  assert.deepEqual(
    readRecording({ status: "ready", reference: null }, "BTCUSDT", "1h"),
    { status: "ready", reference: null },
  );
});
