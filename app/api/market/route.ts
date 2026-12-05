import { NextRequest, NextResponse } from "next/server";
import { INTERVAL_MS, type Timeframe } from "../../../lib/config";
import { parseKlines, type MarketData } from "../../../lib/market-data";
import {requireMarketAccess} from '../../../db/accounts';
import {recordFeedHealth} from '../../../db/admin-store';
import {AccessError} from '../../../lib/access-policy';
import { isCurrentMarketSource, SOURCE_CHANGED, sourceKey, marketKlinesUrl } from '../../../lib/market-source';
import { fetchFuturesMarket, FeedPausedError } from '../../../db/market-feed';
const cache = new Map<string, { expires: number; data: MarketData }>();
export async function GET(request: NextRequest) {
  if (!isCurrentMarketSource(request.nextUrl.searchParams.get('marketSource')))
    return NextResponse.json({ error: SOURCE_CHANGED }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  const symbol =
    request.nextUrl.searchParams.get("symbol")?.toUpperCase() ?? "";
  const interval = request.nextUrl.searchParams.get("interval") ?? "";
  if (!symbol || !Object.hasOwn(INTERVAL_MS, interval))
    return NextResponse.json(
      { error: "Unsupported market or timeframe." },
      { status: 400 },
    );
  try { await requireMarketAccess(symbol,interval as Timeframe); } catch(e){return NextResponse.json({error:e instanceof AccessError?e.message:'Account access is unavailable.'},{status:e instanceof AccessError?e.status:503,headers:{'Cache-Control':'private, no-store'}});}
  const key = sourceKey(`${symbol}:${interval}`);
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now())
    return NextResponse.json(cached.data, {
      headers: { "Cache-Control": "no-store" },
    });
  try {
    const url = marketKlinesUrl(symbol, interval);
    url.searchParams.set("limit", "400");
    const snapshotTime = Date.now();
    const response = await fetchFuturesMarket(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("Provider unavailable");
    const data = parseKlines(
      await response.json(),
      symbol,
      interval as Timeframe,
      snapshotTime,
      1,
    );
    await recordFeedHealth(symbol,interval as Timeframe,true).catch(()=>{});
    cache.set(key, { expires: Date.now() + 3000, data });
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    await recordFeedHealth(symbol,interval as Timeframe,false,error instanceof Error ? error.message : 'Market feed unavailable').catch(()=>{});
    return NextResponse.json(
      { error: error instanceof FeedPausedError ? error.message : "The futures market feed is temporarily unavailable." },
      { status: 502, headers: { "Cache-Control": "no-store", "Retry-After": String(error instanceof FeedPausedError ? Math.max(1,Math.ceil((error.retryAt-Date.now())/1000)) : 15) } },
    );
  }
}
