export const MARKET_SOURCE = 'perp-feed-01';
export const MARKET_REST = 'https://api.mexc.com';
export const sourceKey = (key: string) => `${MARKET_SOURCE}:${key}`;
// Preserve the project's identity and settings after the exchange's rename.
export const marketSymbol = (symbol: string) => (symbol === 'TONUSDT' ? 'GRAMUSDT' : symbol).replace(/USDT$/, '_USDT');
export const marketTicker = (symbol: string) => marketSymbol(symbol).replace(/_USDT$/, '');
export const isCurrentMarketSource = (source: unknown) => source === MARKET_SOURCE;
export const SOURCE_CHANGED = 'Refresh Sentinel to load the latest chart feed.';
export const marketQuery = (symbol: string, interval: string) => new URLSearchParams({ symbol, interval, marketSource: MARKET_SOURCE });
export function marketKlinesUrl(symbol: string, interval: string) {
  const url = new URL(`/api/v1/contract/kline/${marketSymbol(symbol)}`, MARKET_REST);
  url.search = new URLSearchParams({ interval }).toString();
  return url;
}
