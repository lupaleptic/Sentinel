"use client";
import { useEffect, useState } from "react";
import { SOCIAL_TOPICS, type MembershipTier } from "../lib/config";
import {useRuntime,marketAllowed} from '../components/runtime-provider';
export type SocialData = {
  symbol: string;
  activityRatio: number;
  mentions24h: number;
  sentimentScore: number;
  activityLevel: "low" | "medium" | "high" | "surging";
  sentiment: "positive" | "negative" | "neutral";
  updatedAt: number;
  source: "lunarcrush" | "sample";
};
export function useSocialFeed(
  symbol: string,
  tier: MembershipTier,
  sample: boolean,
) {
  const catalog=useRuntime(),market=catalog.markets.find(m=>m.ticker===symbol);
  const interval=market?.timeframes.find(tf=>catalog.access.timeframes.includes(tf));
  const allowed=!!interval&&!!market&&marketAllowed(catalog,market.symbol,interval)&&catalog.access.social;
  const topic=SOCIAL_TOPICS[symbol]??market?.name.toLowerCase()??symbol.toLowerCase();
  const [result, setResult] = useState<{
    symbol: string;
    data: SocialData | null;
    loading: boolean;
    error: string;
  }>({ symbol: "", data: null, loading: false, error: "" });
  useEffect(() => {
    if (tier !== "Pro" || !allowed) return;
    let cancelled = false;
    let controller: AbortController | null = null;
    async function load() {
      setResult((old) => ({
        symbol,
        data: old.symbol === symbol ? old.data : null,
        loading: true,
        error: "",
      }));
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 10000);
      try {
        const response = await fetch(
          `/api/social?topic=${encodeURIComponent(topic)}&symbol=${symbol}&interval=${interval}`,
          { signal: controller.signal, cache: "no-store" },
        );
        const data = (await response.json()) as Partial<SocialData> | null;
        if (!response.ok) throw new Error("Social data is not connected.");
        if (
          !data ||
          data.symbol !== symbol ||
          ![
            data.activityRatio,
            data.mentions24h,
            data.sentimentScore,
            data.updatedAt,
          ].every(Number.isFinite) ||
          data.sentimentScore! < 0 ||
          data.sentimentScore! > 100 ||
          data.activityRatio! < 0 ||
          data.mentions24h! < 0 ||
          data.source !== "lunarcrush" ||
          !["low", "medium", "high", "surging"].includes(
            data.activityLevel ?? "",
          ) ||
          !["positive", "neutral", "negative"].includes(data.sentiment ?? "")
        )
          throw new Error("Social data is unavailable.");
        if (!cancelled)
          setResult({
            symbol,
            data: data as SocialData,
            loading: false,
            error: "",
          });
      } catch {
        if (!cancelled)
          setResult({
            symbol,
            data: null,
            loading: false,
            error: "Social data is not connected.",
          });
      } finally {
        clearTimeout(timeout);
      }
    }
    if (!sample) void load();
    const timer = setInterval(() => {
      if (!sample) void load();
    }, 600000);
    return () => {
      cancelled = true;
      controller?.abort();
      clearInterval(timer);
    };
  }, [symbol, tier, sample, allowed, topic, interval]);
  if (tier !== "Pro" || !allowed) return { data: null, loading: false, error: "" };
  if (sample)
    return {
      data: {
        symbol,
        activityRatio: 2.5,
        mentions24h: 12480,
        sentimentScore: 42,
        activityLevel: "high",
        sentiment: "negative",
        updatedAt: 0,
        source: "sample",
      } as SocialData,
      loading: false,
      error: "",
    };
  return result.symbol === symbol
    ? result
    : { data: null, loading: true, error: "" };
}
