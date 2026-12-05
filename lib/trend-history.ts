import { marketKlinesUrl } from './market-source.ts';
import { fetchMexcKlines } from './mexc-feed.ts';
import { INTERVAL_MS, type Timeframe } from './config.ts';
import { validCandle, type Candle } from './market-data.ts';

// Fetch only completed candles. No browser-supplied prices enter shared history.
export async function fetchClosedCandles(symbol: string, interval: Timeframe, from: number,
  now: number, initial = false, fetcher: typeof fetch = fetchMexcKlines): Promise<Candle[]> {
  const duration = INTERVAL_MS[interval], boundary = Math.floor(now / duration) * duration;
  const candles: Candle[] = [];
  let cursor = from;
  for (let page = 0; page < 4 && cursor < boundary; page++) {
    const url = marketKlinesUrl(symbol, interval);
    for (const [key,value] of Object.entries({startTime:String(cursor),endTime:String(boundary-1),limit:'1000'})) url.searchParams.set(key,value);
    const response = await fetcher(url, { cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Market history unavailable (HTTP ${response.status})`);
    const rows: unknown = await response.json();
    if (initial && !candles.length && Array.isArray(rows) && !rows.length) return [];
    if (!Array.isArray(rows) || !rows.length || rows.length > 1000) throw new Error('Incomplete market history');
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 7 || [0, 1, 2, 3, 4, 6].some(i => row[i] === null || row[i] === '' || row[i] === undefined)) throw new Error('Invalid historical candle');
      const candle: Candle = { openTime: Number(row[0]), closeTime: Number(row[6]), open: Number(row[1]),
        high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), closed: true };
      if (initial && candles.length === 0 && candle.openTime > cursor) cursor = candle.openTime;
      if (!validCandle(candle) || candle.openTime !== cursor || candle.openTime % duration !== 0 ||
        candle.closeTime - candle.openTime !== duration - 1 || candle.closeTime >= boundary) throw new Error('Missing or invalid historical interval');
      candles.push(candle);
      cursor += duration;
    }
  }
  return candles;
}
