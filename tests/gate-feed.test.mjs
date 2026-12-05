// The static web preview's browser data path: native page requests are
// translated to the browser-friendly exchange and validated unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchBrowserKlines, fetchBrowserMarket, BROWSER_REST } from '../lib/gate-feed.ts';
import { marketKlinesUrl } from '../lib/market-source.ts';
import { validateMarketData } from '../lib/market-data.ts';

const HOUR = 3600000;
const NOW = Date.UTC(2026, 11, 5, 10, 30);
const realFetch = globalThis.fetch, realNow = Date.now;
let calls = [];
let drop = null; // an open time (ms) to leave out, to simulate a gap

test.beforeEach(() => {
  calls = []; drop = null; Date.now = () => NOW;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    assert.equal(url.origin, BROWSER_REST);
    assert.equal(url.pathname, '/api/v4/futures/usdt/candlesticks');
    const step = { '1m': 60000, '1h': HOUR, '8h': 8 * HOUR }[url.searchParams.get('interval')];
    assert.ok(step, 'a supported interval is requested');
    const rows = [];
    for (let t = Number(url.searchParams.get('from')) * 1000; t <= Number(url.searchParams.get('to')) * 1000; t += step) {
      if (t === drop) continue;
      const open = 100 + (t / step) % 7;
      rows.push({ t: t / 1000, o: String(open), h: String(open + 2), l: String(open - 1), c: String(open + 1), v: 5 });
    }
    return Response.json(rows);
  };
});
test.after(() => { globalThis.fetch = realFetch; Date.now = realNow; });

test('requests are translated to the browser exchange with the mapped contract', async () => {
  const url = marketKlinesUrl('TONUSDT', '1h'); url.searchParams.set('limit', '100');
  const rows = await (await fetchBrowserKlines(url)).json();
  assert.equal(rows.length, 100);
  assert.equal(calls[0].searchParams.get('contract'), 'GRAM_USDT');
  assert.equal(rows.at(-1)[0], Math.floor(NOW / HOUR) * HOUR, 'the open candle is included');
});

test('3m candles are built from three 1m candles aligned to UTC; 8h is native', async () => {
  const url = marketKlinesUrl('BTCUSDT', '3m'); url.searchParams.set('limit', '10');
  const rows = await (await fetchBrowserKlines(url)).json();
  assert.equal(calls[0].searchParams.get('interval'), '1m');
  assert.equal(rows.length, 10);
  assert.ok(rows.every((r) => r[0] % 180000 === 0));
  const eight = marketKlinesUrl('BTCUSDT', '8h'); eight.searchParams.set('limit', '5');
  const native = await (await fetchBrowserKlines(eight)).json();
  assert.equal(calls.at(-1).searchParams.get('interval'), '8h');
  assert.ok(native.every((r) => r[0] % (8 * HOUR) === 0));
});

test('a missing candle is rejected instead of being filled in', async () => {
  drop = Math.floor(NOW / HOUR) * HOUR - 5 * HOUR;
  const url = marketKlinesUrl('BTCUSDT', '1h'); url.searchParams.set('limit', '50');
  await assert.rejects(fetchBrowserKlines(url), /Missing futures candle interval/);
});

test('fetchBrowserMarket answers like /api/market', async () => {
  const response = await fetchBrowserMarket('BTCUSDT', '1h');
  assert.equal(response.status, 200);
  const data = validateMarketData(await response.json(), 'BTCUSDT', '1h', 1);
  assert.equal(data.candles.length, 400);
  assert.equal(data.candles.at(-1).closed, false);
});

test('fetchBrowserMarket reports an unavailable feed without inventing prices', async () => {
  globalThis.fetch = async () => new Response('busy', { status: 429 });
  const response = await fetchBrowserMarket('BTCUSDT', '1h');
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /temporarily unavailable/);
});
