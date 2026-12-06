import { getRawDb } from './binding';
import { fetchMexcKlines } from '../lib/mexc-feed.ts';
import { marketKlinesUrl } from '../lib/market-source.ts';

type ProviderRow = { retry_at: number; probe_until: number; checked_at: number; status: number; detail: string };
const PAUSE_MS = 5 * 60 * 1000;
const PROVIDER = 'mexc-futures';

export class FeedPausedError extends Error {
  retryAt: number;
  constructor(retryAt: number) {
    super('The market provider is refusing requests. Sentinel will retry automatically after a short pause.');
    this.name = 'FeedPausedError';
    this.retryAt = retryAt;
  }
}

export const fetchProviderRequest: typeof fetch = async (input, init) => {
  const db = await getRawDb(), now = Date.now();
  await db.prepare('INSERT INTO sentinel_provider_health (provider) VALUES (?) ON CONFLICT DO NOTHING').bind(PROVIDER).run();
  const gate = await db.prepare('SELECT retry_at,probe_until,checked_at,status,detail FROM sentinel_provider_health WHERE provider=?').bind(PROVIDER).first<ProviderRow>();
  if (!gate) throw new Error('Market provider status unavailable');
  if (gate.retry_at > now) throw new FeedPausedError(gate.retry_at);
  let probe = false;
  if (gate.retry_at > 0) {
    const claim = await db.prepare('UPDATE sentinel_provider_health SET probe_until=? WHERE provider=? AND retry_at<=? AND probe_until<=? RETURNING provider')
      .bind(now + 15000, PROVIDER, now, now).first();
    if (!claim) throw new FeedPausedError(Math.max(now + 15000, gate.probe_until));
    probe = true;
  }
  let response: Response;
  try { response = await fetch(input, init); }
  catch (error) {
    await db.prepare('UPDATE sentinel_provider_health SET retry_at=MAX(retry_at,?),probe_until=0,checked_at=?,status=0,detail=? WHERE provider=?')
      .bind(now + 15000, now, error instanceof Error ? error.message : String(error), PROVIDER).run();
    throw error;
  }
  if ([403,418,429,451].includes(response.status)) {
    const retry = response.headers.get('retry-after');
    const seconds = retry ? Number(retry) : 0;
    const retryAt = Math.max(Date.now() + PAUSE_MS, Number.isFinite(seconds) ? Date.now() + seconds * 1000 : Date.parse(retry ?? '') || 0);
    await db.prepare('UPDATE sentinel_provider_health SET retry_at=MAX(retry_at,?),probe_until=0,checked_at=?,status=?,detail=? WHERE provider=?')
      .bind(retryAt, Date.now(), response.status, `HTTP ${response.status}`, PROVIDER).run();
    const detail = (await response.clone().text().catch(()=>`HTTP ${response.status}; response body unavailable`)).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,900);
    await db.prepare('UPDATE sentinel_provider_health SET detail=? WHERE provider=? AND retry_at=?').bind(detail,PROVIDER,retryAt).run();
    throw new FeedPausedError(retryAt);
  }
  if (response.ok) {
    // A success already in flight cannot clear a newer rejection from another request.
    await db.prepare('UPDATE sentinel_provider_health SET retry_at=0,probe_until=0,checked_at=?,status=200,detail=? WHERE provider=? AND retry_at=? AND checked_at=?')
      .bind(Date.now(), probe ? 'Connection recovered' : 'Connection healthy', PROVIDER, gate.retry_at, gate.checked_at).run();
  } else if (probe) {
    await db.prepare('UPDATE sentinel_provider_health SET retry_at=?,probe_until=0,checked_at=?,status=?,detail=? WHERE provider=?')
      .bind(Date.now()+15000,Date.now(),response.status,'Provider unavailable',PROVIDER).run();
  }
  return response;
};

export const fetchFuturesMarket: typeof fetch = (input, init) => fetchMexcKlines(input, init, fetchProviderRequest);

let connectionCheckAt = 0;
// Fixed public read-only probes verify production connectivity and candle
// alignment without entering shared trend history. D1 limits every probe to
// once per hour across Worker instances, including requests from old tabs.
export async function checkFuturesConnection() {
  const now = Date.now();
  if (now - connectionCheckAt < 3600000) return;
  connectionCheckAt = now;
  const db = await getRawDb();
  for (const [symbol, interval] of [['BTCUSDT','1h'],['BTCUSDT','8h'],['BTCUSDT','3d'],['BTCUSDT','1d'],['SAGAUSDT','1h'],['TONUSDT','1h'],['THEUSDT','1h'],['RIVERUSDT','1h']]) {
    const provider = `mexc-futures-check:${symbol}:${interval}`;
    await db.prepare('INSERT INTO sentinel_provider_health (provider) VALUES (?) ON CONFLICT DO NOTHING').bind(provider).run();
    const claim = await db.prepare('UPDATE sentinel_provider_health SET probe_until=? WHERE provider=? AND checked_at<? AND probe_until<=? RETURNING provider')
      .bind(now + 30000, provider, now - 3600000, now).first();
    if (!claim) continue;
    let status = 502, detail = '';
    try {
      const url = marketKlinesUrl(symbol, interval); url.searchParams.set('limit','3');
      const response = await fetchFuturesMarket(url, {cache:'no-store',signal:AbortSignal.timeout(5000)});
      if (!response.ok) throw new Error(`Futures provider HTTP ${response.status}`);
      const rows: unknown = await response.json();
      if (!Array.isArray(rows) || !rows.length) throw new Error('No futures candles returned');
      status = 200;
      detail = JSON.stringify({symbol,interval,candles:rows.length,first:rows[0][0],latest:rows.at(-1)[0],close:rows.at(-1)[4]});
    } catch(error) { detail = error instanceof Error ? error.message : String(error); }
    await db.prepare('UPDATE sentinel_provider_health SET checked_at=?,status=?,detail=?,probe_until=0 WHERE provider=?')
      .bind(Date.now(),status,detail.slice(0,900),provider).run();
  }
}
