import { futuresBody } from './futures-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMexcKlines } from '../lib/mexc-feed.ts';
import { parseKlines, validateMarketData } from '../lib/market-data.ts';
import { MARKET_REST, MARKET_SOURCE, marketKlinesUrl, marketSymbol } from '../lib/market-source.ts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MIN = 60 * 1000;
const UTC_DAY = Date.UTC(2026, 8, 11);
const originalNow = Date.now;
let now = UTC_DAY + 17 * HOUR;
test.beforeEach(() => { now = UTC_DAY + 17 * HOUR; Date.now = () => now; });
test.after(() => { Date.now = originalNow; });

function candle(time, duration, index = 0, inclusive = false) {
  const open = 100 + index;
  return [time, String(open), String(open + 3), String(open - 2), String(open + 1), '12', time + duration - Number(inclusive)];
}

function request(interval, start, end, limit, symbol = 'BTCUSDT') {
  const url = marketKlinesUrl(symbol, interval);
  for (const [key, value] of Object.entries({ startTime: start, endTime: end, limit })) {
    if (value != null) url.searchParams.set(key, String(value));
  }
  return url;
}

function provider(calls, transform = rows => rows) {
  return async input => {
    const url = new URL(input);
    calls.push(url);
    assert.equal(url.origin, MARKET_REST);
    assert.match(url.pathname, /^\/api\/v1\/contract\/kline\/[A-Z0-9]+_USDT$/);
    assert.equal(url.searchParams.get('limit'), null);
    const duration = { Min1:HOUR/60,Min5:HOUR/12,Min15:HOUR/4,Min30:HOUR/2,Min60:HOUR,Hour4:4*HOUR,Hour8:8*HOUR,Day1:DAY }[url.searchParams.get('interval')];
    assert.ok(duration, 'the provider receives a documented native interval');
    const start = Number(url.searchParams.get('start')) * 1000;
    const end = Number(url.searchParams.get('end')) * 1000;
    assert.ok(end - start < 2000 * duration, 'requests fit the native 2,000-candle page');
    const rows = [];
    for (let time = start; time <= end; time += duration) rows.push(candle(time, duration, rows.length, rows.length % 2 === 0));
    return Response.json(futuresBody(transform(rows, calls.length, url)));
  };
}

test('1,000 normalized hourly candles use one bounded futures page and native Min60', async () => {
  now += HOUR / 2;
  const start = Math.floor(now / HOUR) * HOUR - 999 * HOUR;
  const calls = [];
  const rows = await (await fetchMexcKlines(request('1h', start, now, 1000), undefined, provider(calls, rows => rows.reverse()))).json();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls.map(url => url.searchParams.get('interval')), ['Min60']);
  assert.deepEqual(calls.map(url => Number(url.searchParams.get('start')) * 1000), [start]);
  assert.equal(Number(calls[0].searchParams.get('end')) * 1000, Math.floor(now / 1000) * 1000);
  assert.equal(rows.length, 1000);
  for (let i = 0; i < rows.length; i++) {
    assert.equal(rows[i][0], start + i * HOUR, 'newest-first native pages are sorted chronologically');
    assert.equal(rows[i][6], rows[i][0] + HOUR - 1, 'native open seconds yield inclusive millisecond close boundaries');
  }
  const data = parseKlines(rows, 'BTCUSDT', '1h', now);
  assert.equal(data.marketSource, MARKET_SOURCE);
  assert.equal(data.candles.at(-1).closed, false);
  assert.equal(data.candles.at(-2).closed, true);
});

test('3m candles aggregate three UTC 1m candles, including across native page boundaries', async () => {
  now = UTC_DAY + 3 * MIN - 1;
  const start = UTC_DAY - 799 * 3 * MIN;
  const calls = [];
  const rows = await (await fetchMexcKlines(request('3m', start, now, 800), undefined, provider(calls))).json();
  assert.equal(calls.length, 2, '2400 underlying 1m candles require two pages');
  assert.ok(calls.every(url => url.searchParams.get('interval') === 'Min1'));
  assert.equal(rows.length, 800);
  for (let i = 0; i < rows.length; i++) {
    assert.equal(rows[i][0], start + i * 3 * MIN);
    assert.equal(rows[i][0] % (3 * MIN), 0);
    assert.equal(rows[i][6], rows[i][0] + 3 * MIN - 1);
  }
  // Native candles 1998 and 1999 end page one; candle 2000 begins page two.
  assert.deepEqual(rows[666].slice(1, 5), [2098, 2102, 98, 101]);
});

test('completed and current partial 3m candles use first open, extremes and latest close', async () => {
  now = UTC_DAY + 4 * MIN + 30000;
  const baseRows = [
    [UTC_DAY, '100', '110', '90', '105', '1', UTC_DAY + MIN],
    [UTC_DAY + MIN, '105', '120', '95', '115', '1', UTC_DAY + 2 * MIN - 1],
    [UTC_DAY + 2 * MIN, '115', '119', '80', '85', '1', UTC_DAY + 3 * MIN],
    [UTC_DAY + 3 * MIN, '85', '100', '70', '90', '1', UTC_DAY + 4 * MIN],
    [UTC_DAY + 4 * MIN, '90', '130', '85', '125', '1', UTC_DAY + 5 * MIN],
  ];
  const rows = await (await fetchMexcKlines(request('3m', UTC_DAY, now, 2), undefined, async () => Response.json(futuresBody(baseRows.reverse())))).json();
  assert.deepEqual(rows, [
    [UTC_DAY, 100, 120, 80, 85, 0, UTC_DAY + 3 * MIN - 1],
    [UTC_DAY + 3 * MIN, 85, 130, 70, 125, 0, UTC_DAY + 6 * MIN - 1],
  ]);
  const data = parseKlines(rows, 'BTCUSDT', '3m', now, 1);
  assert.deepEqual(data.candles.map(row => row.closed), [true, false]);
});

test('a listing beginning mid-3m interval drops that incomplete group and retains the next valid one', async () => {
  now = UTC_DAY + 4 * MIN + 30000;
  const rows = await (await fetchMexcKlines(request('3m', UTC_DAY, now, 2), undefined, provider([], rows => rows.slice(1)))).json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0][0], UTC_DAY + 3 * MIN);
  assert.doesNotThrow(() => parseKlines(rows, 'SAGAUSDT', '3m', now, 1));
});

test('a young listing can supply a current quote without passing the strategy warm-up requirement', async () => {
  now += HOUR / 2;
  const current = Math.floor(now / HOUR) * HOUR;
  const rows = await (await fetchMexcKlines(request('1h', current - 399 * HOUR, now, 400, 'SAGAUSDT'), undefined,
    provider([], rows => rows.slice(-3)))).json();
  assert.equal(rows.length, 3);
  const quote = parseKlines(rows, 'SAGAUSDT', '1h', now, 1);
  assert.equal(validateMarketData(quote, 'SAGAUSDT', '1h', 1), quote);
  assert.throws(() => parseKlines(rows, 'SAGAUSDT', '1h', now), /Incomplete candle history/);
  assert.throws(() => validateMarketData(quote, 'SAGAUSDT', '1h'), /Invalid candle history/);
});

test('TON uses the renamed GRAM market while other project symbols stay exact', async () => {
  assert.equal(marketSymbol('TONUSDT'), 'GRAM_USDT');
  assert.equal(marketSymbol('SAGAUSDT'), 'SAGA_USDT');
  const calls = [];
  await fetchMexcKlines(request('1h', UTC_DAY + 16 * HOUR, now, 2, 'TONUSDT'), undefined, provider(calls));
  assert.equal(calls[0].pathname, '/api/v1/contract/kline/GRAM_USDT');
});

test('internal gaps, duplicates and malformed prices or boundaries are rejected', async () => {
  const invalid = [
    ['missing middle candle', rows => rows.filter((_, i) => i !== 1)],
    ['duplicate candle', rows => [rows[0], ...rows]],
    ['non-numeric price', rows => { rows[0][4] = 'NaN'; return rows; }],
    ['zero low', rows => { rows[0][3] = '0'; return rows; }],
    ['high below close', rows => { rows[0][2] = '99'; return rows; }],
    ['low above open', rows => { rows[0][3] = '101'; return rows; }],
    ['unaligned open boundary', rows => { rows[0][0] += 1; return rows; }],
    ['candle outside request window', rows => { rows[0][0] -= HOUR; rows[0][6] -= HOUR; return rows; }],
  ];
  for (const [reason, mutate] of invalid) {
    await assert.rejects(fetchMexcKlines(request('1h', UTC_DAY, UTC_DAY + 3 * HOUR - 1, 3), undefined, provider([], mutate)), undefined, reason);
  }
  await assert.rejects(fetchMexcKlines(request('1h', UTC_DAY, UTC_DAY + HOUR - 1, 1), undefined, async () => Response.json({ code: -1121, msg: 'Invalid symbol' })), /Invalid futures history response/);
});

test('gaps between native pages and an incomplete completed 3m candle are rejected', async () => {
  const start = UTC_DAY - 800 * 3 * MIN;
  await assert.rejects(fetchMexcKlines(request('3m', start, now, 800), undefined,
    provider([], (rows, page) => page === 2 ? rows.slice(1) : rows)), /Missing futures candle interval/);
  await assert.rejects(fetchMexcKlines(request('3m', UTC_DAY, UTC_DAY + 3 * MIN - 1, 1), undefined,
    provider([], rows => rows.slice(0, 2))), /Futures history does not cover the requested window|Incomplete combined futures candle/);
});

test('provider failures retain status and Retry-After, and invalid requests never call the provider', async () => {
  const failure = new Response('Slow down', { status: 429, headers: { 'Retry-After': '60' } });
  assert.equal(await fetchMexcKlines(request('1h', UTC_DAY, now, 20), undefined, async () => failure), failure);
  for (const url of [
    new URL('https://example.com/api/v3/klines?symbol=BTCUSDT&interval=1h'),
    request('60m', UTC_DAY, now, 20),
    request('1h', UTC_DAY + 1, now, 20),
    request('1h', UTC_DAY, now, 1001),
  ]) await assert.rejects(fetchMexcKlines(url, undefined, async () => { assert.fail('invalid input reached provider'); }));
});

test('spot sources and mismatched native arrays are rejected', async () => {
  const current = Math.floor(now / HOUR) * HOUR;
  const rows = await (await fetchMexcKlines(request('1h',current,now,1),undefined,provider([]))).json();
  const data = parseKlines(rows,'BTCUSDT','1h',now,1);
  for (const marketSource of ['mexc-spot-v1','binance-spot-v1',undefined])
    assert.throws(()=>validateMarketData({...data,marketSource},'BTCUSDT','1h',1),/Wrong market response/);
  const malformed=futuresBody(rows);malformed.data.close=[];
  await assert.rejects(fetchMexcKlines(request('1h',current,now,1),undefined,async()=>Response.json(malformed)),/Invalid futures history response/);
});

test('8h candles are read natively and 3d candles combine three UTC days', async () => {
  const calls = [];
  const eight = await (await fetchMexcKlines(request('8h', undefined, now, 5), undefined, provider(calls))).json();
  assert.equal(calls[0].searchParams.get('interval'), 'Hour8');
  assert.ok(eight.every(r => r[0] % (8 * HOUR) === 0 && r[6] === r[0] + 8 * HOUR - 1));
  const more = [];
  const three = await (await fetchMexcKlines(request('3d', undefined, now, 4), undefined, provider(more))).json();
  assert.ok(more.every(url => url.searchParams.get('interval') === 'Day1'));
  assert.equal(three.length, 4);
  assert.ok(three.every(r => r[0] % (3 * DAY) === 0 && r[6] === r[0] + 3 * DAY - 1));
});
