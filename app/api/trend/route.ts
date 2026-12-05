import { INTERVAL_MS, type Timeframe } from '../../../lib/config';
import {requireMarketAccess} from '../../../db/accounts';
import {publishedStrategy,recordFeedHealth} from '../../../db/admin-store';
import {AccessError} from '../../../lib/access-policy';
import { loadTrend } from '../../../db/trends';
import { isCurrentMarketSource, SOURCE_CHANGED } from '../../../lib/market-source';
import { FeedPausedError, checkFuturesConnection } from '../../../db/market-feed';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const symbol = params.get('symbol') ?? '', interval = params.get('interval') ?? '';
  const headers = { 'Cache-Control': 'no-store' };
  if (!isCurrentMarketSource(params.get('marketSource'))) {
    if (symbol === 'BTCUSDT' && interval === '1h') await checkFuturesConnection().catch(() => {});
    return Response.json({ error: SOURCE_CHANGED }, { status: 409, headers });
  }
  if (!symbol || !Object.hasOwn(INTERVAL_MS, interval))
    return Response.json({ error: 'Unsupported market or timeframe.' }, { status: 400, headers });
  try { await requireMarketAccess(symbol,interval as Timeframe); const config=await publishedStrategy();if(params.get('version')&&params.get('version')!==config.version)throw new AccessError('Signal settings changed. Refresh Sentinel.',409);
    const result=await loadTrend(symbol,interval as Timeframe,config);await recordFeedHealth(symbol,interval as Timeframe,true).catch(()=>{});return Response.json(result,{headers}); }
  catch (error) {
    if(error instanceof AccessError)return Response.json({error:error.message},{status:error.status,headers});
    if(error instanceof FeedPausedError)return Response.json({error:error.message},{status:503,headers:{...headers,'Retry-After':String(Math.max(1,Math.ceil((error.retryAt-Date.now())/1000)))}});
    await recordFeedHealth(symbol,interval as Timeframe,false,error instanceof Error ? error.message : 'Confirmed reading unavailable').catch(()=>{});
    console.error('Confirmed trend read failed', symbol, interval, error instanceof Error ? error.message : String(error));
    return Response.json({ error: error instanceof Error && error.message === 'More market history is needed'
      ? 'This market needs more completed candles before Sentinel can calculate a confirmed reading.'
      : 'The confirmed reading is temporarily unavailable.' }, { status: 503, headers });
  }
}
