import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const sql = new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../drizzle/0005_condemned_maverick.sql', import.meta.url), 'utf8'));
globalThis.__providerDb = { prepare(query) { return { args: [], bind(...args) { this.args=args;return this; }, async run() { return sql.prepare(query).run(...this.args); }, async first() { return sql.prepare(query).get(...this.args)??null; } }; } };
registerHooks({ resolve(specifier, context, next) {
  if (specifier === './binding' && context.parentURL?.includes('/db/market-feed.ts')) return { url:'data:text/javascript,export async function getRawDb(){return globalThis.__providerDb}',shortCircuit:true };
  return next(specifier,context);
} });
const { fetchProviderRequest, FeedPausedError } = await import('../db/market-feed.ts');
const { fetchProviderRequest: otherWorker } = await import('../db/market-feed.ts?worker=2');
const originalFetch=globalThis.fetch, originalNow=Date.now;
let now=1789140000000, calls=0, send;
const url='https://api.mexc.com/api/v1/contract/kline/BTC_USDT?interval=Min60';
test.beforeEach(() => {
  sql.exec('DELETE FROM sentinel_provider_health'); calls=0;
  Date.now=()=>now;
  globalThis.fetch=async input=>{
    assert.equal(new URL(input).hostname,'api.mexc.com');
    calls++; return send();
  };
});
test.after(() => { globalThis.fetch=originalFetch;Date.now=originalNow;sql.close(); });

test('a rejection pauses every worker and market; only one request probes recovery', async()=>{
  send=()=>new Response('Request blocked',{status:403});
  await assert.rejects(fetchProviderRequest(url),FeedPausedError);
  const retryAt=sql.prepare("SELECT retry_at FROM sentinel_provider_health WHERE provider='mexc-futures'").get().retry_at;
  assert.equal(retryAt,now+300000);
  await assert.rejects(otherWorker(url.replace('BTCUSDT','SAGAUSDT')),/retry automatically/);
  assert.equal(calls,1);
  now=retryAt+1;
  let complete, started;
  const ready=new Promise(resolve=>{started=resolve;});
  send=()=>{started();return new Promise(resolve=>{complete=resolve;});};
  const recovering=fetchProviderRequest(url); await ready;
  await assert.rejects(otherWorker(url),/retry automatically/);
  assert.equal(calls,2);
  complete(Response.json([])); await recovering;
  assert.equal(sql.prepare("SELECT retry_at FROM sentinel_provider_health WHERE provider='mexc-futures'").get().retry_at,0);
  send=()=>Response.json([]); await otherWorker(url);assert.equal(calls,3);
});

test('an older success cannot undo a newer denial, even within the same millisecond', async()=>{
  let complete,started;
  const ready=new Promise(resolve=>{started=resolve;});
  send=()=>{started();return new Promise(resolve=>{complete=resolve;});};
  const old=fetchProviderRequest(url);await ready;
  send=()=>new Response('Blocked',{status:403});
  await assert.rejects(otherWorker(url),/retry automatically/);
  complete(Response.json([]));await old;
  await assert.rejects(fetchProviderRequest(url),/retry automatically/);
  assert.equal(calls,2);
});

test('a provider Retry-After longer than five minutes is respected',async()=>{
  send=()=>new Response('',{status:429,headers:{'Retry-After':'900'}});
  await assert.rejects(fetchProviderRequest(url),error=>error.retryAt===now+900000);
});
