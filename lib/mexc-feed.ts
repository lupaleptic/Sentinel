import { INTERVAL_MS, type Timeframe } from './config.ts';
import { MARKET_REST } from './market-source.ts';

// The exchange interval each timeframe is read from, and how many of its
// candles make one Sentinel candle. 3M and 3D are built from 1M and 1D candles,
// aligned to the Unix epoch (UTC).
const NATIVE: Record<Timeframe, [string, number]> = {
  '3m': ['Min1', 3], '5m': ['Min5', 1], '15m': ['Min15', 1], '30m': ['Min30', 1], '1h': ['Min60', 1],
  '4h': ['Hour4', 1], '8h': ['Hour8', 1], '1d': ['Day1', 1], '3d': ['Day1', 3],
};

// Normalize MEXC perpetual futures arrays, seconds and 2,000-candle pages once,
// before candles enter Sentinel's existing strategy or shared history.
export async function fetchMexcKlines(input: Parameters<typeof fetch>[0], init?: RequestInit,
  send: typeof fetch = fetch): Promise<Response> {
  const request = new URL(input instanceof Request ? input.url : input);
  const interval = request.searchParams.get('interval') as Timeframe;
  const symbol = request.pathname.slice('/api/v1/contract/kline/'.length);
  const limit = Number(request.searchParams.get('limit') ?? 400);
  if (request.origin !== MARKET_REST || request.pathname !== `/api/v1/contract/kline/${symbol}` ||
      !Object.hasOwn(INTERVAL_MS, interval) || !/^[A-Z0-9]{2,25}_USDT$/.test(symbol) ||
      !Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('Invalid futures history request');
  const duration = INTERVAL_MS[interval], [nativeInterval, ratio] = NATIVE[interval];
  const baseDuration = duration / ratio;
  const end = Math.min(Number(request.searchParams.get('endTime') ?? Date.now()), Date.now());
  const start = Number(request.searchParams.get('startTime') ?? Math.max(0, Math.floor(end / duration) * duration - (limit - 1) * duration));
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start % duration || end < start)
    throw new Error('Invalid futures history window');
  const until = Math.min(end, start + limit * duration - 1);
  const rows: unknown[][] = [];
  for (let cursor = start; cursor <= until;) {
    const pageEnd = Math.min(until, cursor + 2000 * baseDuration - 1);
    const url = new URL(`/api/v1/contract/kline/${symbol}`, MARKET_REST);
    url.search = new URLSearchParams({ interval: nativeInterval, start: String(cursor / 1000), end: String(Math.floor(pageEnd / 1000)) }).toString();
    const response = await send(url, init);
    if (!response.ok) return response;
    const body = await response.json() as { success?: boolean; code?: number; data?: Record<string, unknown[]> };
    const data = body?.data, fields = ['time','open','high','low','close'];
    if (body?.success !== true || body.code !== 0 || !data || !Array.isArray(data.time) || data.time.length > 2000 ||
        fields.some(field => !Array.isArray(data[field]) || data[field].length !== data.time.length))
      throw new Error('Invalid futures history response');
    const page: unknown[][] = data.time.map((_, index) => {
      const values = fields.map(field => data[field][index]);
      if (values.some(value => value == null || value === '' || !Number.isFinite(Number(value))))
        throw new Error('Invalid futures candle');
      const [seconds, open, high, low, close] = values.map(Number);
      const openTime = seconds * 1000;
      if (!Number.isSafeInteger(openTime) || openTime < cursor || openTime > pageEnd || openTime % baseDuration ||
          low <= 0 || low > Math.min(open, close) || high < Math.max(open, close))
        throw new Error('Invalid futures candle interval');
      return [openTime, open, high, low, close, data.vol?.[index] ?? 0, openTime + baseDuration - 1];
    }).sort((a, b) => Number(a[0]) - Number(b[0]));
    for (const row of page) {
      if (rows.length && Number(row[0]) !== Number(rows.at(-1)![0]) + baseDuration)
        throw new Error('Missing futures candle interval');
      rows.push(row);
    }
    cursor = pageEnd + 1;
  }
  if (rows.length && Number(rows.at(-1)![0]) !== Math.floor(until / baseDuration) * baseDuration)
    throw new Error('Futures history does not cover the requested window');
  if (ratio === 1) return Response.json(rows);
  const groups = new Map<number, unknown[][]>();
  for (const row of rows) {
    const boundary = Math.floor(Number(row[0]) / duration) * duration;
    const group = groups.get(boundary) ?? [];
    group.push(row); groups.set(boundary, group);
  }
  const aggregated: unknown[][] = [];
  for (const [boundary, group] of groups) {
    // A new listing can begin midway through a combined interval.
    if (Number(group[0][0]) !== boundary && aggregated.length === 0) continue;
    const expected = Math.min(ratio, Math.floor((until - boundary) / baseDuration) + 1);
    if (group.length !== expected || group.some((row, i) => Number(row[0]) !== boundary + i * baseDuration))
      throw new Error('Incomplete combined futures candle');
    aggregated.push([boundary, group[0][1], Math.max(...group.map(r=>Number(r[2]))),
      Math.min(...group.map(r=>Number(r[3]))), group.at(-1)![4], 0, boundary + duration - 1]);
  }
  return Response.json(aggregated);
}
