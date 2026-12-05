// The runtime catalog for the static web preview. It mirrors the defaults in
// sql/fresh-install.sql: every market and timeframe is open, Social Pulse is off.
import { PAIRS, TIMEFRAMES } from './config.ts';
import { DEFAULT_STRATEGY } from './strategy-config.ts';
import type { RuntimeCatalog } from './admin-types.ts';

const ALL = TIMEFRAMES;

export const STATIC_CATALOG: RuntimeCatalog = {
  markets: PAIRS.map((p, i) => ({
    symbol: p.symbol, name: p.symbol === 'TONUSDT' ? 'Gram (formerly TON)' : p.name, ticker: p.ticker,
    category: 'Crypto', status: 'active', sortOrder: i, timeframes: ALL, revision: 1,
  })),
  plans: [],
  strategy: DEFAULT_STRATEGY,
  access: {
    id: null, name: null, role: 'user', status: 'anonymous', plan: null, source: 'preview',
    expiresAt: null, marketLimit: PAIRS.length, timeframes: ALL, social: false,
  },
  billingConnected: false,
};
