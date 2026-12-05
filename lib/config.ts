export type Timeframe =
  | "1m"
  | "5m"
  | "15m"
  | "30m"
  | "1h"
  | "4h"
  | "12h"
  | "1d";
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
];

export const STARTER_TIMEFRAMES: Timeframe[] = ["1h", "4h", "12h", "1d"];
export const PLUS_PRO_TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "30m"];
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
};
export const TF_LABEL: Record<Timeframe, string> = {
  "1m": "1M",
  "5m": "5M",
  "15m": "15M",
  "30m": "30M",
  "1h": "1H",
  "4h": "4H",
  "12h": "12H",
  "1d": "1D",
};
export const MEMBERSHIP_PLANS = [
  {
    name: "Starter",
    price: 10,
    perks: [
      { label: "5 futures markets" },
      { label: "All timeframes", locked: true },
      { label: "Social Pulse", locked: true },
    ],
  },
  {
    name: "Plus",
    price: 49,
    perks: [
      { label: "20 futures markets" },
      { label: "All timeframes" },
      { label: "Social Pulse", locked: true },
    ],
  },
  {
    name: "Pro",
    price: 79,
    perks: [
      { label: "All markets" },
      { label: "All timeframes" },
      { label: "Social Pulse" },
    ],
  },
] as const;
export const TIER_MARKET_LIMITS: Record<MembershipTier, number> = {
  Starter: 5,
  Plus: 20,
  Pro: PAIRS.length,
};

export const INTERVAL_MS: Record<Timeframe, number> = {
  "1m": 60000,
  "5m": 300000,
  "15m": 900000,
  "30m": 1800000,
  "1h": 3600000,
  "4h": 14400000,
  "12h": 43200000,
  "1d": 86400000,
};
