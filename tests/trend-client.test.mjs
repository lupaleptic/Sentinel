import test from 'node:test';
import assert from 'node:assert/strict';
import { requestTrend, retryTrend, trendIsCurrent, subscribeTrend, getTrendError, getCachedTrend, trendKey } from '../lib/trend-client.ts';
import { createTrendMemory, TREND_VERSION } from '../lib/trend-engine.ts';
import { recoverDirectTrend, replayTrendCandles } from '../lib/trend-recovery.ts';
import { performanceHistoryEvents, performancePeriods } from '../lib/performance-periods.ts';
import { INTERVAL_MS } from '../lib/config.ts';
import { MARKET_SOURCE } from '../lib/market-source.ts';

function serverResult(symbol, interval, now) {
  const duration = INTERVAL_MS[interval], through = Math.floor(now / duration) * duration;
  const candles = Array.from({ length: 800 }, (_, i) => {
    const openTime = through - (800 - i) * duration;
    const price = 200 + 20 * Math.sin(openTime / duration / 12);
    return { openTime, closeTime: openTime + duration - 1, open: price, high: price + 1, low: price - 1, close: price, closed: true };
  });
  const result = replayTrendCandles(createTrendMemory(), candles, symbol, interval, now);
  return { ...result, marketSource: MARKET_SOURCE, through, version: TREND_VERSION, symbol, interval, origin: 'shared', events: performanceHistoryEvents(result.events) };
}
function marketResponse(input) {
  const url = new URL(input);
  const duration = INTERVAL_MS[url.searchParams.get('interval')];
  const rows = [];
  for (let time = Number(url.searchParams.get('startTime')); time <= Number(url.searchParams.get('endTime')) && rows.length < 1000; time += duration) {
    const price = 200 + 20 * Math.sin(time / duration / 12);
    rows.push([time, String(price), String(price + 1), String(price - 1), String(price), '1', time + duration - 1]);
  }
  return Response.json(rows);
}

test('requests are shared and cached; a complete outage expires the reading and exposes a retryable error', async t => {
  let now = 1789000020000, calls = 0, notifications = 0;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async () => { calls++; return Response.json(serverResult('BTCUSDT', '5m', now)); });
  const unsubscribe = subscribeTrend(trendKey('BTCUSDT','5m'), () => notifications++);
  const [a, b] = await Promise.all([requestTrend('BTCUSDT', '5m'), requestTrend('BTCUSDT', '5m')]);
  assert.deepEqual(a, b);
  assert.equal(calls, 1);
  assert.equal(notifications, 1);
  await requestTrend('BTCUSDT', '5m');
  assert.equal(calls, 1);
  now += 300000;
  assert.equal(trendIsCurrent(a, '5m', now), false);
  t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response('', { status: 503 }); });
  await assert.rejects(requestTrend('BTCUSDT', '5m'));
  assert.deepEqual(await requestTrend('BTCUSDT', '5m'), a);
  assert.equal(calls, 2, 'one failed shared request, with no unauthorized direct recovery');
  assert.match(getTrendError(trendKey('BTCUSDT','5m')), /unavailable/);
  now += 60001;
  t.mock.method(globalThis, 'fetch', async () => Response.json(serverResult('BTCUSDT', '5m', now)));
  const current = await requestTrend('BTCUSDT', '5m');
  assert.ok(trendIsCurrent(current, '5m', now));
  assert.equal(getTrendError(trendKey('BTCUSDT','5m')), '');
  unsubscribe();
});

test('server authorization denials never trigger direct recovery or leave cached readings',async t=>{
 const now=1789000020000;t.mock.method(Date,'now',()=>now);let calls=0;
 for(const status of [401,403,404,409]){
  t.mock.method(globalThis,'fetch',async input=>{calls++;assert.ok(String(input).startsWith('/api/trend'));return Response.json({error:'Access denied'},{status});});
  await assert.rejects(retryTrend('DOGSUSDT','5m'),/Access denied/);assert.equal(getCachedTrend(trendKey('DOGSUSDT','5m')),null);
 }
 assert.equal(calls,4);
});

test('a published version uses a separate cache and rejects old-version responses',async t=>{
 const now=1789000020000;t.mock.method(Date,'now',()=>now);
 const {DEFAULT_STRATEGY}=await import('../lib/strategy-config.ts');
 const config={...DEFAULT_STRATEGY,version:'published-test'};
 t.mock.method(globalThis,'fetch',async()=>Response.json(serverResult('DOGSUSDT','5m',now)));
 await assert.rejects(requestTrend('DOGSUSDT','5m',false,config),/Invalid confirmed/);
 assert.equal(getCachedTrend(trendKey('DOGSUSDT','5m',config.version)),null);
 const result=serverResult('DOGSUSDT','5m',now);result.version=result.memory.version=config.version;result.memory.config=config;result.events=[];
 t.mock.method(globalThis,'fetch',async()=>Response.json(result));
 assert.equal((await retryTrend('DOGSUSDT','5m',config)).version,config.version);
 assert.equal(trendIsCurrent(result,'5m',now),false);assert.equal(trendIsCurrent(result,'5m',now,config.version),true);
});

test('a wrong-market or wrong-method shared response cannot populate the cache', async t => {
  for (const interval of ['4h', '8h']) {
    t.mock.method(globalThis, 'fetch', async input => String(input).startsWith('/api/trend')
      ? Response.json({ symbol: 'OTHER', interval, version: 'old' }) : new Response('', { status: 503 }));
    await assert.rejects(requestTrend('ETHUSDT', interval));
    assert.equal(getCachedTrend(trendKey("ETHUSDT",interval)), null);
    assert.match(getTrendError(trendKey("ETHUSDT",interval)), /Invalid confirmed/);
  }
});

test('shared requests require the current provider and never accept unmarked or Binance history', async t => {
  const now = 1789000020000;
  t.mock.method(Date, 'now', () => now);
  for (const source of [undefined, 'mexc-spot-v1', 'binance-spot-v1', 'binance-usdm-perpetual-v1']) {
    const result = { ...serverResult('SAGAUSDT', '5m', now), marketSource: source };
    assert.equal(trendIsCurrent(result, '5m', now), false);
    t.mock.method(globalThis, 'fetch', async input => {
      const query = new URL(String(input), 'https://sentinel.test').searchParams;
      assert.equal(query.get('marketSource'), MARKET_SOURCE);
      return Response.json(result);
    });
    await assert.rejects(retryTrend('SAGAUSDT', '5m'), /Invalid confirmed/);
    assert.equal(getCachedTrend(trendKey('SAGAUSDT', '5m')), null);
  }
});

test('recovery rebuilds a checkpoint from another provider without changing the old evidence', async t => {
  const now = 1789000020000;
  t.mock.method(Date, 'now', () => now);
  const previous = { ...serverResult('SAGAUSDT', '5m', now), marketSource: 'binance-spot-v1' };
  const saved = structuredClone(previous);
  const rebuilt = await recoverDirectTrend('SAGAUSDT', '5m', now, previous, marketResponse);
  const fresh = await recoverDirectTrend('SAGAUSDT', '5m', now, undefined, marketResponse);
  assert.deepEqual(rebuilt, fresh);
  assert.equal(rebuilt.marketSource, MARKET_SOURCE);
  assert.deepEqual(previous, saved);
});

test('recovery rebuilds old recording rules instead of reusing a discarded neutral reference', async t => {
  const now = 1789000020000;
  t.mock.method(Date, 'now', () => now);
  const previous = serverResult('BTCUSDT', '5m', now);
  previous.version = previous.memory.version = 'sentinel-2026-09-v4';
  previous.memory.activeEvent = null;
  previous.memory.state = 'NO CONFIRMED TREND';
  const saved = structuredClone(previous);
  const rebuilt = await recoverDirectTrend('BTCUSDT', '5m', now, previous, async input => marketResponse(input));
  const fresh = await recoverDirectTrend('BTCUSDT', '5m', now, undefined, async input => marketResponse(input));
  assert.deepEqual(rebuilt, fresh);
  assert.deepEqual(previous, saved);
  assert.equal(rebuilt.version, TREND_VERSION);
  assert.ok(rebuilt.memory.activeEvent);
  assert.ok(rebuilt.events.every(event => event.version === TREND_VERSION));
});

test('explicit history refresh reaches shared history even when the current candle is cached', async t => {
  const now = 1789000020000;
  let calls = 0;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async () => { calls++; return Response.json(serverResult('SOLUSDT', '1h', now)); });
  const first = await requestTrend('SOLUSDT', '1h');
  assert.deepEqual(await requestTrend('SOLUSDT', '1h'), first);
  assert.equal(calls, 1);
  assert.deepEqual(await retryTrend('SOLUSDT', '1h'), first);
  assert.equal(calls, 2);
});


test('direct recovery keeps the first neutral ending across later prices and reloads', async t => {
  let now = 1789000020000;
  t.mock.method(Date, 'now', () => now);
  let result = await recoverDirectTrend('XRPUSDT', '5m', now, undefined, marketResponse);
  for (let i = 0; i < 80 && !result.memory.activeEvent; i++) {
    now += 300000;
    result = await recoverDirectTrend('XRPUSDT', '5m', now, result, marketResponse);
  }
  const start = structuredClone(result.memory.activeEvent);
  assert.ok(start);
  for (let i = 0; i < 80 && result.memory.state !== 'NO CONFIRMED TREND'; i++) {
    now += 300000;
    result = await recoverDirectTrend('XRPUSDT', '5m', now, result, marketResponse);
  }
  assert.equal(result.memory.activeEvent, null);
  const end = structuredClone(performancePeriods(result.events).find(p => p.start.id === start.id).end);
  assert.ok(end);
  assert.equal(end.state, 'NO CONFIRMED TREND');
  const saved = JSON.parse(JSON.stringify(result));
  now += 300000;
  const next = await recoverDirectTrend('XRPUSDT', '5m', now, saved, marketResponse);
  assert.deepEqual(performancePeriods(next.events).find(p => p.start.id === start.id).end, end);
  assert.deepEqual(result, saved, 'recovery leaves the previous checkpoint untouched');
});
