import { INTERVAL_MS, type Timeframe } from './config.ts';
import { TREND_VERSION, type TrendResult } from './trend-engine.ts';
import { DEFAULT_STRATEGY, type StrategyConfig } from './strategy-config.ts';
import { MARKET_SOURCE, marketQuery, sourceKey } from './market-source.ts';
import { STATIC_EDITION } from './edition.ts';
const cache = new Map<string, TrendResult>(), pending = new Map<string, Promise<TrendResult>>();
const listeners = new Map<string, Set<() => void>>(), nextAttempt = new Map<string, number>(), errors = new Map<string, string>();
const deniedKeys = new Set<string>();
export function resetDeniedTrends() { for (const key of deniedKeys) nextAttempt.delete(key); deniedKeys.clear(); }
export const trendKey = (symbol: string, interval: Timeframe, version = TREND_VERSION) => sourceKey(`${version}:${symbol}:${interval}`);
export const getCachedTrend = (key: string) => cache.get(key) ?? null;
export const getTrendError = (key: string) => errors.get(key) ?? '';
const notify = (key: string) => listeners.get(key)?.forEach(fn => fn());
export function subscribeTrend(key: string, listener: () => void) { let set = listeners.get(key); if (!set)
    listeners.set(key, set = new Set()); set.add(listener); return () => { set.delete(listener); }; }
export function trendIsCurrent(result: TrendResult | null, interval: Timeframe, now: number, version = TREND_VERSION) { return !!result && result.marketSource === MARKET_SOURCE && result.version === version && result.memory.snapshot?.ready && result.through >= Math.floor(now / INTERVAL_MS[interval]) * INTERVAL_MS[interval] && result.through <= now; }
// The server edition reads confirmations from the shared, authorized server
// history. The static web preview has no server: it rebuilds them in the
// browser from completed candles, labelled as recovered (origin 'direct').
async function computeInBrowser(symbol: string, interval: Timeframe, config: StrategyConfig, previous: TrendResult | undefined) {
    const [{ recoverDirectTrend }, { fetchBrowserKlines }] = await Promise.all([import('./trend-recovery.ts'), import('./gate-feed.ts')]);
    return recoverDirectTrend(symbol, interval, Date.now(), previous, fetchBrowserKlines, config);
}
export function requestTrend(symbol: string, interval: Timeframe, force = false, config: StrategyConfig = DEFAULT_STRATEGY): Promise<TrendResult> {
    const key = trendKey(symbol, interval, config.version), saved = cache.get(key), now = Date.now();
    if (!/^[A-Z0-9]{2,25}USDT$/.test(symbol) || !Object.hasOwn(INTERVAL_MS, interval))
        return Promise.reject(new Error('Unsupported market or timeframe'));
    if (!force && saved && trendIsCurrent(saved, interval, now, config.version) && now < (nextAttempt.get(key) ?? 0))
        return Promise.resolve(saved);
    if (pending.has(key))
        return pending.get(key)!;
    if (!force && now < (nextAttempt.get(key) ?? 0))
        return saved ? Promise.resolve(saved) : Promise.reject(new Error(getTrendError(key) || 'Reading is updating'));
    let retryAt = now + 10000;
    const fetchShared = async (): Promise<TrendResult> => {
        const query = marketQuery(symbol, interval);
        query.set('version', config.version);
        const response = await fetch(`/api/trend?${query}`, { cache: 'no-store', signal: AbortSignal.timeout(35000) });
        if (!response.ok) {
            const body = await response.json().catch(() => ({})) as {
                error?: string;
            };
            if ([401, 403, 404, 409].includes(response.status)) {
                cache.delete(key);
                deniedKeys.add(key); retryAt = Infinity;
                if (typeof window !== 'undefined') window.dispatchEvent(new Event('sentinel-access-refresh'));
            } else {
                const seconds = Number(response.headers.get('Retry-After'));
                if (Number.isFinite(seconds) && seconds > 0) retryAt = Date.now() + Math.min(seconds,3600) * 1000;
            }
            throw new Error(body.error || 'Shared trend history is unavailable.');
        }
        return await response.json() as TrendResult;
    };
    const job = (async () => {
        const result = STATIC_EDITION ? await computeInBrowser(symbol, interval, config, saved) : await fetchShared();
        if (result.marketSource !== MARKET_SOURCE || result.version !== config.version || result.symbol !== symbol || result.interval !== interval || !Number.isFinite(result.through) || result.through > Date.now() || !result.memory?.snapshot?.ready || !result.memory.last?.closed || result.memory.last.closeTime + 1 !== result.through || !Array.isArray(result.events) || result.events.some(e => e.version !== config.version))
            throw new Error('Invalid confirmed reading');
        const previous = cache.get(key);
        if (!previous || result.through >= previous.through)
            cache.set(key, STATIC_EDITION ? result : { ...result, origin: 'shared' });
        errors.delete(key);
        deniedKeys.delete(key);
        nextAttempt.set(key, Date.now() + 5000);
        notify(key);
        return cache.get(key)!;
    })().catch(error => { errors.set(key, error.message); nextAttempt.set(key, retryAt); notify(key); throw error; }).finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
}
export function retryTrend(symbol: string, interval: Timeframe, config = DEFAULT_STRATEGY) { nextAttempt.delete(trendKey(symbol, interval, config.version)); return requestTrend(symbol, interval, true, config); }
