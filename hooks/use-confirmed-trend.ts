"use client";
import { useEffect, useEffectEvent, useState } from 'react';
import type { Timeframe } from '../lib/config';
import { getCachedTrend, getTrendError, requestTrend, retryTrend, subscribeTrend, trendKey } from '../lib/trend-client';

import {useRuntime,marketAllowed} from '../components/runtime-provider';

export function useConfirmedTrend(symbol: string, interval: Timeframe) {
  const catalog=useRuntime(), config=catalog.strategy, allowed=marketAllowed(catalog,symbol,interval);
  const key = trendKey(symbol, interval, config.version);
  const [, update] = useState(0);
  // The key already changes with the strategy version; read the latest config
  // without restarting the timers when the object is re-created.
  const fetchTrend = useEffectEvent(() => requestTrend(symbol, interval, false, config));
  useEffect(() => {
    if(!allowed)return;
    let stopped = false;
    const refresh = () => { void fetchTrend().catch(() => {}).finally(() => { if (!stopped) update(n => n + 1); }); };
    const unsubscribe = subscribeTrend(key, () => update(n => n + 1));
    refresh();
    const timer = setInterval(refresh, 5000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { stopped = true; clearInterval(timer); unsubscribe(); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [key, symbol, interval, allowed]);
  return { result: allowed ? getCachedTrend(key) : null, error: allowed ? getTrendError(key) : "Your access does not include this reading.",
    refresh: () => allowed ? retryTrend(symbol, interval, config) : Promise.reject(new Error('Your access does not include this reading.')),
    retry: () => { if (allowed) void retryTrend(symbol, interval, config).catch(() => {}); } };
}
