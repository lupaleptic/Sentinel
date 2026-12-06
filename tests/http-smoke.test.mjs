// End-to-end smoke test of the *built* app (`npm run build` first) on a
// disposable database with a synthetic futures feed. Replaces v182's
// compiled-Worker tests (rendered-html / trend-api / live-reference-api).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const built = existsSync(path.join(root, '.next/BUILD_ID'));
const PORT = 8790 + Math.floor(Math.random() * 100);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const OWNER = 'owner@example.test';
const LEAK = /mexc|binance|tradingview|lunarcrush/i;
let server, dir;

async function waitUp() {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(`${ORIGIN}/api/runtime`); if (r.status) return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('server did not start');
}

test.before(async () => {
  if (!built) return;
  dir = mkdtempSync(path.join(tmpdir(), 'sentinel-smoke-'));
  server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(PORT)], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'production', NODE_OPTIONS: `--import ${path.join(root, 'tests/support/synthetic-feed.mjs')}`, SENTINEL_DB_PATH: path.join(dir, 'smoke.sqlite'), SENTINEL_ORIGIN: ORIGIN, SENTINEL_OWNER_EMAIL: OWNER, SENTINEL_DEV_LOGIN: '1', SENTINEL_SESSION_SECRET: 'smoke-test-secret-0123456789abcdef0123456789', STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '', LUNARCRUSH_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', (d) => process.env.SMOKE_VERBOSE && process.stderr.write(d));
  await waitUp();
});
test.after(() => { server?.kill(); if (dir) rmSync(dir, { recursive: true, force: true }); });

const q = (symbol, interval, source = 'perp-feed-01') => new URLSearchParams({ symbol, interval, marketSource: source });
async function json(pathname, init) { const r = await fetch(ORIGIN + pathname, init); const text = await r.text(); assert.doesNotMatch(text, LEAK, `${pathname} leaked a provider name`); return { status: r.status, body: text ? JSON.parse(text) : null, headers: r.headers }; }
async function login(email, origin = ORIGIN) {
  const r = await fetch(`${ORIGIN}/auth/dev`, { method: 'POST', redirect: 'manual', headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email, name: 'Smoke', return_to: '/account' }) });
  return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}

test('dashboard, sign-in and account pages render without provider names', { skip: !built && 'run npm run build first' }, async () => {
  for (const p of ['/', '/login']) {
    const r = await fetch(ORIGIN + p); const html = await r.text();
    assert.equal(r.status, 200, p); assert.match(html, /Sentinel/); assert.doesNotMatch(html, LEAK);
  }
  const account = await fetch(`${ORIGIN}/account`, { redirect: 'manual' });
  assert.ok([307, 308].includes(account.status)); assert.match(account.headers.get('location'), /\/login\?return_to=%2Faccount/);
  assert.equal((await fetch(`${ORIGIN}/project-logos/btc.png`)).status, 200);
  assert.equal((await fetch(`${ORIGIN}/fonts/Sentinel-Medium.ttf`)).status, 200);
});

test('guest runtime: 28 markets in order, preview access, forged identity headers ignored', { skip: !built }, async () => {
  const { status, body } = await json('/api/runtime', { headers: { 'oai-authenticated-user-id': 'x', 'oai-authenticated-user-email': OWNER, 'x-forwarded-user': OWNER } });
  assert.equal(status, 200);
  assert.equal(body.markets.length, 28); assert.equal(body.markets[0].symbol, 'BTCUSDT');
  assert.deepEqual(body.markets.slice(-3).map((m) => m.symbol), ['SAGAUSDT', 'THEUSDT', 'RIVERUSDT']);
  assert.equal(body.access.source, 'preview'); assert.deepEqual(body.access.timeframes, ['1h']);
  assert.equal(body.strategy.version, 'sentinel-2026-12-ema-bb-macd-v1'); assert.equal(body.billingConnected, false);
});

test('market gates: token, guest preview market/timeframe only', { skip: !built }, async () => {
  const ok = await json(`/api/market?${q('BTCUSDT', '1h')}`);
  assert.equal(ok.status, 200); assert.ok(ok.body.candles.length > 80 && ok.body.candles.length <= 400); assert.equal(ok.body.marketSource, 'perp-feed-01');
  const c = ok.body.candles.at(-2); assert.equal(c.closeTime - c.openTime, 3599999); assert.equal(c.closed, true);
  assert.equal((await json(`/api/market?${q('BTCUSDT', '1h', 'other-feed')}`)).status, 403);
  assert.equal((await json(`/api/market?${q('ETHUSDT', '1h')}`)).status, 401);
  assert.equal((await json(`/api/market?${q('BTCUSDT', '3m')}`)).status, 401);
  assert.equal((await json(`/api/market?${q('NOPEUSDT', '1h')}`)).status, 404);
});

test('shared trend is reproducible across reads and rejects wrong feed/version', { skip: !built }, async () => {
  const a = await json(`/api/trend?${q('BTCUSDT', '1h')}`);
  assert.equal(a.status, 200, JSON.stringify(a.body)); assert.equal(a.body.origin, 'shared'); assert.equal(a.body.version, 'sentinel-2026-12-ema-bb-macd-v1');
  assert.ok(Array.isArray(a.body.events));
  const b = await json(`/api/trend?${q('BTCUSDT', '1h')}`);
  assert.deepEqual(b.body.events.map((e) => e.id), a.body.events.map((e) => e.id));
  assert.equal(b.body.memory.state, a.body.memory.state);
  for (const e of a.body.events) assert.equal(e.confirmedAt % 3600000, 0);
  assert.equal((await json(`/api/trend?${q('BTCUSDT', '1h', 'old-feed')}`)).status, 409);
  assert.equal((await json(`/api/trend?${q('BTCUSDT', '1h')}&version=sentinel-old`)).status, 409);
});

test('dev sign-in: foreign origin refused; owner bootstraps once and gets staff access + admin', { skip: !built }, async () => {
  assert.equal((await login(OWNER, 'https://evil.example')).status, 403);
  const { status, cookie } = await login(OWNER);
  assert.equal(status, 303); assert.match(cookie, /^sentinel_session=/);
  const rt = await json('/api/runtime', { headers: { cookie } });
  assert.equal(rt.body.access.source, 'staff'); assert.equal(rt.body.access.role, 'owner'); assert.equal(rt.body.access.timeframes.length, 9);
  const admin = await json('/api/admin', { headers: { cookie } });
  assert.equal(admin.status, 200); assert.equal(admin.body.actor.role, 'owner'); assert.equal(admin.body.markets.length, 28);
  for (const page of ['/admin', '/account']) {
    const r = await fetch(ORIGIN + page, { headers: { cookie } }); const html = await r.text();
    assert.equal(r.status, 200, `${page} rendered ${r.status}`); assert.doesNotMatch(html, LEAK); assert.match(html, page === '/admin' ? /Control room|Overview/i : /owner@example\.test/);
  }
  const the = await json(`/api/market?${q('THEUSDT', '3m')}`, { headers: { cookie } });
  assert.equal(the.status, 200);
  // Mutations need same origin + X-Sentinel-Request + JSON.
  const bad = await json('/api/admin', { method: 'POST', headers: { cookie, Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'market.save' }) });
  assert.equal(bad.status, 403);
  const tampered = cookie.slice(0, -2) + (cookie.endsWith('A') ? 'BB' : 'AA');
  assert.equal((await json('/api/runtime', { headers: { cookie: tampered } })).body.access.source, 'preview');
});

test('new user gets the 7-day Starter trial; plan limits apply on the server; billing is disconnected', { skip: !built }, async () => {
  const { cookie } = await login('member@example.test');
  const rt = await json('/api/runtime', { headers: { cookie } });
  assert.equal(rt.body.access.source, 'trial'); assert.equal(rt.body.access.plan, 'Starter'); assert.equal(rt.body.access.marketLimit, 5);
  const fifth = rt.body.markets.filter((m) => m.status === 'active')[4].symbol, sixth = rt.body.markets.filter((m) => m.status === 'active')[5].symbol;
  assert.equal((await json(`/api/market?${q(fifth, '4h')}`, { headers: { cookie } })).status, 200);
  assert.equal((await json(`/api/market?${q(sixth, '4h')}`, { headers: { cookie } })).status, 403);
  assert.equal((await json(`/api/market?${q('BTCUSDT', '15m')}`, { headers: { cookie } })).status, 403);
  assert.equal((await json('/api/admin', { headers: { cookie } })).status, 403);
  const billing = await json('/api/billing', { method: 'POST', headers: { cookie, Origin: ORIGIN, 'X-Sentinel-Request': 'admin', 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'checkout', plan: 'Plus' }) });
  assert.equal(billing.status, 503);
  const social = await json('/api/social?topic=bitcoin&symbol=BTC&interval=1h', { headers: { cookie } });
  assert.ok([401, 403].includes(social.status));
});
