/** A row read from SQLite. Columns depend on the query, so values stay untyped. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped database row
export type DbRow = Record<string, any>;
import type { Timeframe, MembershipTier } from './config';
import type { StrategyConfig } from './strategy-config';
export type AdminRole = 'owner' | 'admin' | 'support' | 'user';
export type ManagedMarket = {
    symbol: string;
    name: string;
    ticker: string;
    category: string;
    status: 'active' | 'paused' | 'hidden' | 'archived';
    sortOrder: number;
    timeframes: Timeframe[];
    revision: number;
};
export type ManagedPlan = {
    id: MembershipTier;
    priceCents: number;
    marketLimit: number | null;
    timeframes: Timeframe[];
    social: boolean;
    enabled: boolean;
    stripePriceId: string | null;
    revision: number;
};
export type AccessProfile = {
    id: string | null;
    name: string | null;
    role: AdminRole;
    status: string;
    plan: MembershipTier | null;
    source: 'staff' | 'subscription' | 'complimentary' | 'trial' | 'preview' | 'none';
    expiresAt: number | null;
    marketLimit: number;
    timeframes: Timeframe[];
    social: boolean;
};
export type RuntimeCatalog = {
    markets: ManagedMarket[];
    plans: ManagedPlan[];
    strategy: StrategyConfig;
    access: AccessProfile;
    billingConnected: boolean;
    announcement?: { message: string; tone: 'info' | 'warning'; updatedAt: number } | null;
};
