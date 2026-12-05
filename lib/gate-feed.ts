// Browser data path for the static (GitHub Pages) edition.
//
// The futures exchange used by the server does not allow browsers on other
// sites to read its API (no CORS), so the static edition reads public USDT
// perpetual candles from a second exchange that does. This module only
// translates one native page request into that exchange's API and answers in
// the same shape, so fetchMexcKlines keeps doing all validation, paging, gap
// checks and 3m / 3d aggregation unchanged.
import { fetchMexcKlines } from './mexc-feed.ts';
import { marketKlinesUrl } from './market-source.ts';
import { parseKlines } from './market-data.ts';
import { INTERVAL_MS, type Timeframe } from './config.ts';

export const BROWSER_REST = 'https://api.gateio.ws';
const INTERVALS: Record<string, string> = {
  Min1: '1m', Min5: '5m', Min15: '15m', Min30: '30m', Min60: '1h', Hour4: '4h', Hour8: '8h', Day1: '1d',
};

type GateCandle = { t: number; o: string; h: string; l: string; c: string; v?: number };

/** Answers a native page request (`/api/v1/contract/kline/SYM_USDT?interval&start&end`). */
export const sendViaGate: typeof fetch = async (input, init) => {
  const request = new URL(input instanceof Request ? input.url : String(input));
  const contract = request.pathname.split('/').at(-1) ?? '';
  const interval = INTERVALS[request.searchParams.get('interval') ?? ''];
  const start = request.searchParams.get('start'), end = request.searchParams.get('end');
  if (!/^[A-Z0-9]{2,25}_USDT$/.test(contract) || !interval || !start || !end) throw new Error('Invalid futures history request');
  const url = new URL('/api/v4/futures/usdt/candlesticks', BROWSER_REST);
  url.search = new URLSearchParams({ contract, interval, from: start, to: end }).toString();
  const response = await fetch(url, { cache: init?.cache, signal: init?.signal, headers: { Accept: 'application/json' } });
  if (!response.ok) return new Response(null, { status: response.status });
  const rows = await response.json() as GateCandle[];
  if (!Array.isArray(rows)) throw new Error('Invalid futures history response');
  // A contract with no trades in a period may omit it; fetchMexcKlines then
  // rejects the gap instead of inventing a price.
  return Response.json({
    success: true, code: 0,
    data: {
      time: rows.map((r) => r.t), open: rows.map((r) => r.o), high: rows.map((r) => r.h),
      low: rows.map((r) => r.l), close: rows.map((r) => r.c), vol: rows.map((r) => r.v ?? 0),
    },
  });
};

/** Drop-in replacement for fetchMexcKlines that reads from the browser-friendly exchange. */
export const fetchBrowserKlines: typeof fetch = (input, init) => fetchMexcKlines(input, init, sendViaGate);

/** The browser equivalent of GET /api/market: the latest 400 candles, open candle included. */
export async function fetchBrowserMarket(symbol: string, interval: string, signal?: AbortSignal): Promise<Response> {
  if (!Object.hasOwn(INTERVAL_MS, interval)) return Response.json({ error: 'Unsupported market or timeframe.' }, { status: 400 });
  const url = marketKlinesUrl(symbol, interval);
  url.searchParams.set('limit', '400');
  const snapshotTime = Date.now();
  try {
    const response = await fetchBrowserKlines(url, { cache: 'no-store', signal });
    if (!response.ok) throw new Error('Provider unavailable');
    return Response.json(parseKlines(await response.json(), symbol, interval as Timeframe, snapshotTime, 1));
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    return Response.json({ error: 'The futures market feed is temporarily unavailable.' }, { status: 502, headers: { 'Retry-After': '15' } });
  }
}
