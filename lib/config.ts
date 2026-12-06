export type Timeframe =
  | "3d"
  | "1d"
  | "8h"
  | "4h"
  | "1h"
  | "30m"
  | "15m"
  | "5m"
  | "3m";
export type MembershipTier = "Starter" | "Plus" | "Pro";
export const PAIRS = [
  { symbol: "BTCUSDT", name: "Bitcoin", ticker: "BTC" },
  { symbol: "ETHUSDT", name: "Ethereum", ticker: "ETH" },
  { symbol: "SOLUSDT", name: "Solana", ticker: "SOL" },
  { symbol: "BNBUSDT", name: "BNB", ticker: "BNB" },
  { symbol: "XRPUSDT", name: "XRP", ticker: "XRP" },
  { symbol: "DOGEUSDT", name: "Dogecoin", ticker: "DOGE" },
  { symbol: "ADAUSDT", name: "Cardano", ticker: "ADA" },
  { symbol: "AVAXUSDT", name: "Avalanche", ticker: "AVAX" },
  { symbol: "LINKUSDT", name: "Chainlink", ticker: "LINK" },
  { symbol: "SUIUSDT", name: "Sui", ticker: "SUI" },
  { symbol: "TRXUSDT", name: "TRON", ticker: "TRX" },
  { symbol: "DOTUSDT", name: "Polkadot", ticker: "DOT" },
  { symbol: "LTCUSDT", name: "Litecoin", ticker: "LTC" },
  { symbol: "BCHUSDT", name: "Bitcoin Cash", ticker: "BCH" },
  { symbol: "NEARUSDT", name: "NEAR", ticker: "NEAR" },
  { symbol: "APTUSDT", name: "Aptos", ticker: "APT" },
  { symbol: "PEPEUSDT", name: "Pepe", ticker: "PEPE" },
  { symbol: "ICPUSDT", name: "Internet Computer", ticker: "ICP" },
  { symbol: "UNIUSDT", name: "Uniswap", ticker: "UNI" },
  { symbol: "AAVEUSDT", name: "Aave", ticker: "AAVE" },
  { symbol: "TONUSDT", name: "Toncoin", ticker: "TON" },
  { symbol: "SHIBUSDT", name: "Shiba Inu", ticker: "SHIB" },
  { symbol: "FILUSDT", name: "Filecoin", ticker: "FIL" },
  { symbol: "ARBUSDT", name: "Arbitrum", ticker: "ARB" },
  { symbol: "DOGSUSDT", name: "Dogs", ticker: "DOGS" },
  { symbol: "SAGAUSDT", name: "Saga", ticker: "SAGA" },
  { symbol: "THEUSDT", name: "THENA", ticker: "THE" },
  { symbol: "RIVERUSDT", name: "River", ticker: "RIVER" },
];

// Largest first. Higher timeframes are in every plan; the lower ones, for
// traders who work the short term, are Plus and Pro.
export const STARTER_TIMEFRAMES: Timeframe[] = ["3d", "1d", "8h", "4h", "1h"];
export const PLUS_PRO_TIMEFRAMES: Timeframe[] = ["30m", "15m", "5m", "3m"];
export const TIMEFRAMES: Timeframe[] = [...STARTER_TIMEFRAMES, ...PLUS_PRO_TIMEFRAMES];
/** Timeframes Sentinel used to offer, mapped to their replacements. */
export const RETIRED_TIMEFRAMES: Record<string, Timeframe> = { "1m": "3m", "12h": "8h" };
export const SOCIAL_TOPICS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "bnb",
  XRP: "xrp",
  DOGE: "dogecoin",
  ADA: "cardano",
  AVAX: "avalanche",
  LINK: "chainlink",
  SUI: "sui",
  TRX: "tron",
  DOT: "polkadot",
  LTC: "litecoin",
  BCH: "bitcoin cash",
  NEAR: "near protocol",
  APT: "aptos",
  PEPE: "pepe",
  ICP: "internet computer",
  UNI: "uniswap",
  AAVE: "aave",
  TON: "toncoin",
  SHIB: "shiba-inu",
  FIL: "filecoin",
  ARB: "arbitrum",
  DOGS: "dogs",
  SAGA: "saga",
  THE: "thena",
  RIVER: "river",
};
export const TF_LABEL: Record<Timeframe, string> = {
  "3d": "3D",
  "1d": "1D",
  "8h": "8H",
  "4h": "4H",
  "1h": "1H",
  "30m": "30M",
  "15m": "15M",
  "5m": "5M",
  "3m": "3M",
};
export const INTERVAL_MS: Record<Timeframe, number> = {
  "3d": 259200000,
  "1d": 86400000,
  "8h": 28800000,
  "4h": 14400000,
  "1h": 3600000,
  "30m": 1800000,
  "15m": 900000,
  "5m": 300000,
  "3m": 180000,
};
