import { storageKey } from './feed-identity';
import { getRawDb } from './binding';
import { PAIRS, STARTER_TIMEFRAMES, TIMEFRAMES, RETIRED_TIMEFRAMES, type Timeframe } from '../lib/config';
import { DEFAULT_STRATEGY, type StrategyConfig } from '../lib/strategy-config';

import type { DbRow, ManagedMarket, ManagedPlan } from '../lib/admin-types';
export type Row = DbRow;
let seeded: Promise<void> | undefined;
const RETIRED_MATCH = Object.keys(RETIRED_TIMEFRAMES).map(tf => `timeframes LIKE '%"${tf}"%'`).join(' OR ');
/** Stored timeframe lists, with retired timeframes mapped to their replacements. */
function frames(json: string): Timeframe[] {
    const list = (JSON.parse(json) as string[]).map(tf => RETIRED_TIMEFRAMES[tf] ?? tf).filter((tf): tf is Timeframe => (TIMEFRAMES as string[]).includes(tf));
    return TIMEFRAMES.filter(tf => list.includes(tf));
}
export async function adminDb() {
    const db = await getRawDb();
    if (!seeded)
        seeded = (async () => {
            await db.prepare('CREATE TABLE IF NOT EXISTS sentinel_settings (key text PRIMARY KEY NOT NULL, value text NOT NULL, updated_at integer NOT NULL)').run();
            const now = Date.now(), all = JSON.stringify(TIMEFRAMES);
            await db.batch([
                ...PAIRS.map((p, i) => db.prepare('INSERT INTO sentinel_markets (symbol,name,ticker,category,status,sort_order,timeframes,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').bind(p.symbol, p.name, p.ticker, 'Crypto', 'active', i, all, now)),
                ...[['Starter', 1000, 5, JSON.stringify(STARTER_TIMEFRAMES), 0], ['Plus', 4900, 20, all, 0], ['Pro', 7900, null, all, 1]].map(p => db.prepare('INSERT INTO sentinel_plans (id,price_cents,market_limit,timeframes,social,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING').bind(...p, now)),
                db.prepare('INSERT INTO sentinel_strategies (id,name,parameters,status,created_by,created_at,published_at,note) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').bind(DEFAULT_STRATEGY.version, DEFAULT_STRATEGY.name, JSON.stringify(DEFAULT_STRATEGY.parameters), 'default', 'system', now, 0, 'Published Sentinel v5, preserved without parameter changes.'),
                db.prepare('INSERT INTO sentinel_state (id,live_version) VALUES (?,?) ON CONFLICT DO NOTHING').bind('global', DEFAULT_STRATEGY.version),
                // Timeframe set of December 2026: 1M became 3M and 12H became 8H,
                // and 3D was added. Rows still on the old set move to the new one.
                db.prepare(`UPDATE sentinel_markets SET timeframes=?, revision=revision+1, updated_at=? WHERE ${RETIRED_MATCH}`).bind(all, now),
                db.prepare(`UPDATE sentinel_plans SET timeframes=?, revision=revision+1, updated_at=? WHERE id='Starter' AND (${RETIRED_MATCH})`).bind(JSON.stringify(STARTER_TIMEFRAMES), now),
                db.prepare(`UPDATE sentinel_plans SET timeframes=?, revision=revision+1, updated_at=? WHERE id!='Starter' AND (${RETIRED_MATCH})`).bind(all, now),
            ]);
        })().catch(e => { seeded = undefined; throw e; });
    await seeded;
    return db;
}
export function marketRow(r: Row): ManagedMarket { return { symbol: r.symbol, name: r.symbol === 'TONUSDT' ? 'Gram (formerly TON)' : r.name, ticker: r.ticker, category: r.category, status: r.status, sortOrder: r.sort_order, timeframes: frames(r.timeframes), revision: r.revision }; }
export function planRow(r: Row): ManagedPlan { return { id: r.id, priceCents: r.price_cents, marketLimit: r.market_limit, timeframes: frames(r.timeframes), social: !!r.social, enabled: !!r.enabled, stripePriceId: r.stripe_price_id, revision: r.revision }; }
export async function listMarkets(includeArchived = false) { const db = await adminDb(); return (await db.prepare(`SELECT * FROM sentinel_markets ${includeArchived ? '' : "WHERE status != 'archived'"} ORDER BY sort_order,symbol`).all<Row>()).results.map(marketRow); }
export async function listPlans() { const db = await adminDb(); return (await db.prepare('SELECT * FROM sentinel_plans ORDER BY price_cents,id').all<Row>()).results.map(planRow); }
export async function publishedStrategy(): Promise<StrategyConfig> {
    const db = await adminDb();
    const r = await db.prepare('SELECT s.* FROM sentinel_strategies s JOIN sentinel_state a ON a.live_version=s.id WHERE a.id=?').bind('global').first<Row>();
    if (!r)
        throw new Error('Published signal settings are unavailable.');
    return { version: r.id, name: r.name, parameters: JSON.parse(r.parameters), publishedAt: r.published_at ?? 0 };
}
export async function recordFeedHealth(symbol: string, interval: Timeframe, ok: boolean, message = '') {
    try {
        const db = await adminDb();
        const now = Date.now();
        await db.prepare(`INSERT INTO sentinel_feed_health (symbol,interval,checked_at,success_at,status,message) VALUES (?,?,?,?,?,?) ON CONFLICT(symbol,interval) DO UPDATE SET checked_at=excluded.checked_at,success_at=COALESCE(excluded.success_at,sentinel_feed_health.success_at),status=excluded.status,message=excluded.message WHERE sentinel_feed_health.checked_at < ? OR sentinel_feed_health.status != excluded.status`).bind(storageKey(symbol), interval, now, ok ? now : null, ok ? 'healthy' : 'error', message.slice(0, 240), now - 60000).run();
    }
    catch {
        console.error('Feed health could not be recorded');
    }
}

export type Announcement = { message: string; tone: 'info' | 'warning'; updatedAt: number };
/** The dashboard banner set in Admin -> Overview, or null when none is set. */
export async function getAnnouncement(): Promise<Announcement | null> {
    const db = await adminDb();
    const row = await db.prepare("SELECT value, updated_at FROM sentinel_settings WHERE key='announcement'").first<Row>();
    if (!row) return null;
    try {
        const v = JSON.parse(row.value) as { message?: string; tone?: string };
        return v.message ? { message: v.message, tone: v.tone === 'warning' ? 'warning' : 'info', updatedAt: row.updated_at } : null;
    } catch { return null; }
}
