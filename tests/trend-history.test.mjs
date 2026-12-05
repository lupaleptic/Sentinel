import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchClosedCandles } from '../lib/trend-history.ts';

const duration = 180000;
const row = i => [i * duration, '100', '101', '99', '100', '1', (i + 1) * duration - 1];
test('history pages use exact consecutive completed candles and stop at the last close', async () => {
  const calls = [];
  const fetcher = async input => {
    const url = new URL(input); calls.push(url);
    const from = Number(url.searchParams.get('startTime')) / duration;
    const end = Math.floor(Number(url.searchParams.get('endTime')) / duration);
    return Response.json(Array.from({ length: Math.min(1000, end - from + 1) }, (_, i) => row(from + i)));
  };
  const candles = await fetchClosedCandles('BTCUSDT', '3m', 0, 2500 * duration + 20000, false, fetcher);
  assert.equal(candles.length, 2500);
  assert.equal(calls.length, 3);
  assert.equal(candles.at(-1).closeTime, 2500 * duration - 1);
  assert.ok(candles.every(c => c.closed));
  assert.equal((await fetchClosedCandles('BTCUSDT', '3m', 0, 6000 * duration, false, fetcher)).length, 4000, 'long outages resume in bounded batches');
});
test('missing, duplicate, invalid and open candles fail instead of contaminating history', async () => {
  for (const rows of [[], [row(1)], [row(0), row(0)], [row(0), row(2)], [[0, null, '101', '99', '100', '1', 59999]], [row(0), row(1), row(2)]]) {
    await assert.rejects(fetchClosedCandles('BTCUSDT', '3m', 0, 2 * duration + 100, false, async () => Response.json(rows)));
  }
  await assert.rejects(fetchClosedCandles('BTCUSDT', '3m', 0, 2 * duration, false, async () => new Response('', { status: 503 })));
});
test('new listings may start later only when creating their first checkpoint', async () => {
  const fetcher = async () => Response.json([row(5), row(6)]);
  const candles = await fetchClosedCandles('BTCUSDT', '3m', 0, 7 * duration, true, fetcher);
  assert.equal(candles[0].openTime, 5 * duration);
  await assert.rejects(fetchClosedCandles('BTCUSDT', '3m', 0, 7 * duration, false, fetcher));
});
