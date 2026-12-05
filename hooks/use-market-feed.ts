"use client";
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import type { Timeframe } from "../lib/config";
import { useConfirmedTrend } from "./use-confirmed-trend";
import { previewTrend } from "../lib/trend-engine";
import { trendIsCurrent, requestTrend } from "../lib/trend-client";
import { EMPTY_SNAPSHOT } from "../lib/signals";
import type { Recording } from "../lib/live-reference";
import {
  validateMarketData,
  type MarketData,
  type Transition,
} from "../lib/market-data";

import { marketQuery, sourceKey } from '../lib/market-source';
import { STATIC_EDITION } from '../lib/edition';
import { fetchBrowserMarket } from '../lib/gate-feed';

import {useRuntime,marketAllowed} from '../components/runtime-provider';

type Feed = {
  key: string;
  data: MarketData | null;
  receivedAt: number;
  error: string;
  transport: "stream" | "polling";
  transition: Transition;
  recording: Recording | null;
};
const emptyTransition: Transition = {
  phase: "closed",
  openTime: 0,
  direction: 0,
};
export function useMarketFeed(
  symbol: string,
  interval: Timeframe,
  { recordLive = true }: { recordLive?: boolean } = {},
) {
  const catalog=useRuntime(), config=catalog.strategy, allowed=marketAllowed(catalog,symbol,interval);
  const key = sourceKey(`${config.version}:${symbol}:${interval}`);
  // The key already changes with the strategy version; read the latest
  // config without restarting the feed when the object is re-created.
  const warmTrend = useEffectEvent(() => { void requestTrend(symbol, interval, false, config).catch(() => {}); });
  const confirmation = useConfirmedTrend(symbol, interval);
  const confirmed = confirmation.result;
  const [feed, setFeed] = useState<Feed>({
    key: "",
    data: null,
    receivedAt: 0,
    error: "",
    transport: "polling",
    transition: emptyTransition,
    recording: null,
  });
  const [now, setNow] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((v) => v + 1), []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if(!allowed){setFeed(old=>({...old,key,data:null,error:"Your access does not include this reading."}));return;}
    let denied = false, cancelled = false, busy = false;
    let controller: AbortController | null = null;
    let retryAt = 0;
    let transition = emptyTransition;
    const recording: Recording | null = null;
    setFeed({
      key,
      data: null,
      receivedAt: 0,
      error: "",
      transport: "polling",
      transition,
      recording,
    });
    const apply = (data: MarketData) => {
      if (cancelled || denied) return;
      const candle = data.candles.at(-1)!;
      transition = { phase: candle.closed ? "closed" : "live", openTime: candle.openTime, direction: 0 };
      warmTrend();
      setFeed({
        key,
        data,
        receivedAt: Date.now(),
        error: "",
        transport: "polling",
        transition,
        recording,
      });
    };
    const refresh = async () => {
      if (cancelled || denied || busy || Date.now() < retryAt) return;
      busy = true;
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 20000);
      try {
        // The static web preview has no /api/market; the browser reads the feed itself.
        const response = STATIC_EDITION
          ? await fetchBrowserMarket(symbol, interval, controller.signal)
          : await fetch(`/api/market?${marketQuery(symbol, interval)}`, { cache: "no-store", signal: controller.signal });
        if (cancelled) return;
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          if (cancelled) return;
          if ([401, 403, 404, 409].includes(response.status)) {
            denied = true;
            setFeed(old => ({ ...old, data: null }));
            window.dispatchEvent(new Event('sentinel-access-refresh'));
          }
          const seconds = Number(response.headers.get('Retry-After'));
          if (seconds > 0 && Number.isFinite(seconds)) retryAt = Date.now() + Math.min(seconds, 3600) * 1000;
          throw new Error(typeof body?.error === 'string' ? body.error : denied
            ? 'Your access changed. Open your account to continue.' : 'Market feed unavailable');
        }
        apply(validateMarketData(await response.json(), symbol, interval, 1));
      } catch (error) {
        if (!cancelled) {
          setFeed(old => old.key === key ? {
            ...old,
            error: error instanceof Error && error.name !== 'AbortError'
              ? error.message : "The feed is delayed. Retrying…",
          } : old);
        }
      } finally {
        clearTimeout(timeout);
        busy = false;
      }
    };
    void refresh();
    const poll = setInterval(() => {
      void refresh();
    }, 10000);
    const recover = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("online", recover);
    document.addEventListener("visibilitychange", recover);
    return () => {
      cancelled = true;
      controller?.abort();
      clearInterval(poll);
      window.removeEventListener("online", recover);
      document.removeEventListener("visibilitychange", recover);
    };
  }, [key, symbol, interval, attempt, recordLive, allowed]);
  const data = allowed && feed.key === key ? feed.data : null;
  const fallback = EMPTY_SNAPSHOT;
  const stale = !!data && (!!feed.error || now - feed.receivedAt > 25000 || now - data.fetchedAt > 25000);
  const confirmedCurrent = Boolean(trendIsCurrent(confirmed, interval, now, config.version));
  const current = data?.candles.at(-1);
  const preview = useMemo(() => confirmed && current && confirmedCurrent
    ? previewTrend(confirmed.memory, current, interval) : null, [confirmed, current, interval, confirmedCurrent]);
  const event = confirmedCurrent ? confirmed?.memory.activeEvent : null;
  const recording: Recording | null = confirmed ? {
    status: confirmedCurrent ? "ready" : "unavailable",
    reference: event && event.state !== "NO CONFIRMED TREND" ? {
      symbol, interval, candleOpenTime: event.candleOpenTime, recordedAt: event.confirmedAt,
      price: event.price, source: "confirmed-close", eventId: event.id, version: event.version,
      state: event.state, recovered: event.source === "recovered",
      direct: confirmed?.origin === 'direct',
    } : null,
  } : null;
  return {
    data, snapshot: confirmed?.memory.snapshot ?? fallback, preview,
    state: !stale && confirmedCurrent ? confirmed!.memory.state : "UNAVAILABLE" as const,
    confirming: !confirmedCurrent, events: confirmed?.events ?? [],
    recoveredReading: confirmedCurrent && confirmed?.origin === 'direct',
    trendError: confirmedCurrent ? '' : confirmation.error,
    retryConfirmation: confirmation.retry,
    refreshHistory: confirmation.refresh,
    confirmedAt: confirmed?.through ?? null,
    now, stale,
    loading: allowed && !data && !feed.error,
    error: feed.key === key ? feed.error : "",
    transport: feed.transport,
    transition: data ? feed.transition : emptyTransition,
    closedAt: current ? current.closeTime + 1 : null,
    // Open time of the chart's last momentum point: the forming candle when a
    // preview is drawn, otherwise the last confirmed candle. Points are consecutive.
    chartEndTime: preview && current ? current.openTime : confirmed?.memory.last?.openTime ?? null,
    coverageFrom: confirmed?.coverageFrom ?? null,
    confirmedState: confirmed?.memory.state ?? null,
    recording,
    retry,
  };
}
