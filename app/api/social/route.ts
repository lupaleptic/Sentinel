import {INTERVAL_MS,type Timeframe} from '../../../lib/config';
import {requireMarketAccess} from '../../../db/accounts';
import {AccessError} from '../../../lib/access-policy';
import { NextRequest, NextResponse } from "next/server";
import { socialMetrics } from "../../../lib/social-data";

type ActivityLevel = "low" | "medium" | "high" | "surging";
type Sentiment = "positive" | "neutral" | "negative";
type JsonRecord = Record<string, unknown>;

const TOPICS = new Map([
  ["bitcoin", "BTC"],
  ["ethereum", "ETH"],
  ["solana", "SOL"],
  ["bnb", "BNB"],
  ["xrp", "XRP"],
  ["dogecoin", "DOGE"],
  ["cardano", "ADA"],
  ["avalanche", "AVAX"],
  ["chainlink", "LINK"],
  ["sui", "SUI"],
  ["tron", "TRX"],
  ["polkadot", "DOT"],
  ["litecoin", "LTC"],
  ["bitcoin cash", "BCH"],
  ["near protocol", "NEAR"],
  ["aptos", "APT"],
  ["pepe", "PEPE"],
  ["internet computer", "ICP"],
  ["uniswap", "UNI"],
  ["aave", "AAVE"],
  ["toncoin", "TON"],
  ["shiba-inu", "SHIB"],
  ["filecoin", "FIL"],
  ["arbitrum", "ARB"],
  ["dogs", "DOGS"],
]);

const CACHE_TTL = 10 * 60 * 1000;
const memoryCache = new Map<
  string,
  { expiresAt: number; payload: SocialPayload }
>();

type SocialPayload = {
  symbol: string;
  topic: string;
  mentions24h: number;
  baselineMentions: number;
  activityRatio: number;
  activityLevel: ActivityLevel;
  sentimentScore: number;
  sentiment: Sentiment;
  source: "lunarcrush";
  updatedAt: number;
};

function asRecord(value: unknown): JsonRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function unwrapCurrent(body: unknown) {
  const root = asRecord(body);
  if (!root) return null;
  const data = root.data;
  if (Array.isArray(data)) return asRecord(data[0]);
  return asRecord(data) ?? root;
}

function unwrapSeries(body: unknown) {
  const root = asRecord(body);
  if (!root) return [];
  const data = root.data;
  if (Array.isArray(data))
    return data
      .map(asRecord)
      .filter((item): item is JsonRecord => item !== null);
  const dataRecord = asRecord(data);
  if (!dataRecord) return [];
  for (const field of ["time_series", "timeseries", "history", "items"]) {
    const series = dataRecord[field];
    if (Array.isArray(series))
      return series
        .map(asRecord)
        .filter((item): item is JsonRecord => item !== null);
  }
  return [];
}

function activityLevel(ratio: number): ActivityLevel {
  if (ratio < 0.7) return "low";
  if (ratio < 1.5) return "medium";
  if (ratio < 3) return "high";
  return "surging";
}

function sentimentLabel(score: number): Sentiment {
  if (score > 55) return "positive";
  if (score < 45) return "negative";
  return "neutral";
}

async function fetchLunarCrush(url: string, apiKey: string) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
    next: { revalidate: 600 },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok)
    throw new Error(`LunarCrush request failed (${response.status})`);
  return response.json() as Promise<unknown>;
}

export async function GET(request: NextRequest) {
  const topic =
    request.nextUrl.searchParams.get("topic")?.trim().toLowerCase() ?? "";
  const requestedSymbol =
    request.nextUrl.searchParams.get("symbol")?.trim().toUpperCase() ?? "";
  const symbol = TOPICS.get(topic)??requestedSymbol;
  try {const interval=request.nextUrl.searchParams.get("interval")??"1h";if(!Object.hasOwn(INTERVAL_MS,interval))throw new AccessError("Unsupported timeframe.",400);const {market}=await requireMarketAccess(`${requestedSymbol}USDT`,interval as Timeframe,true);if(!TOPICS.has(topic)&&topic!==market.name.toLowerCase())throw new AccessError("Unsupported social topic.",400);}catch(e){return NextResponse.json({error:e instanceof AccessError?e.message:"Account access unavailable"},{status:e instanceof AccessError?e.status:503,headers:{"Cache-Control":"private, no-store"}});}
  if (!symbol || requestedSymbol !== symbol)
    return NextResponse.json(
      { error: "Unsupported project." },
      { status: 400 },
    );

  const cached = memoryCache.get(topic);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const apiKey = process.env.LUNARCRUSH_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "Connect LunarCrush to activate live social data.",
        code: "SOCIAL_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }

  try {
    const now = Math.floor(Date.now() / 1000);
    const start = now - 31 * 24 * 60 * 60;
    const baseUrl = "https://lunarcrush.com/api4/public/topic";
    const [currentBody, historyBody] = await Promise.all([
      fetchLunarCrush(`${baseUrl}/${encodeURIComponent(topic)}/v1`, apiKey),
      fetchLunarCrush(
        `${baseUrl}/${encodeURIComponent(topic)}/time-series/v2?bucket=day&start=${start}&end=${now}`,
        apiKey,
      ),
    ]);

    const current = unwrapCurrent(currentBody);
    const history = unwrapSeries(historyBody);
    if (!current || history.length < 7)
      throw new Error("Incomplete LunarCrush response");

    const { mentions24h, sentimentScore, baselineMentions, activityRatio } =
      socialMetrics(current, history, now);
    const payload: SocialPayload = {
      symbol,
      topic,
      mentions24h: Math.round(mentions24h),
      baselineMentions: Math.round(baselineMentions),
      activityRatio,
      activityLevel: activityLevel(activityRatio),
      sentimentScore,
      sentiment: sentimentLabel(sentimentScore),
      source: "lunarcrush",
      updatedAt: Date.now(),
    };
    memoryCache.set(topic, { payload, expiresAt: Date.now() + CACHE_TTL });
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Social feed error", error);
    return NextResponse.json(
      {
        error: "Live social data is temporarily unavailable.",
        code: "SOCIAL_PROVIDER_ERROR",
      },
      { status: 502 },
    );
  }
}
