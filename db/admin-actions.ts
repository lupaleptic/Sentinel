import { storageKey } from './feed-identity';
import { adminDb, listMarkets, listPlans, getAnnouncement, type Row } from './admin-store';
import { requireAdmin } from './accounts';
import { AccessError, canEdit, safeInteger, safeText, validateTimeframes } from '../lib/access-policy';
import { validateParameters } from '../lib/strategy-config';
import { INTERVAL_MS, type Timeframe } from '../lib/config';
import { createTrendMemory } from '../lib/trend-engine';
import { replayTrendCandles } from '../lib/trend-recovery';
import { fetchClosedCandles } from '../lib/trend-history';
import { MARKET_REST, marketSymbol } from '../lib/market-source';
import { fetchProviderRequest } from './market-feed';
const actorCondition = "EXISTS (SELECT 1 FROM sentinel_users actor WHERE actor.id=? AND actor.revision=? AND actor.role=? AND actor.status='active')";
const actorParams = (actor: Row) => [actor.id, actor.revision, actor.role];
async function checkedBatch(db: Awaited<ReturnType<typeof adminDb>>, statements: Parameters<typeof db.batch>[0]) {
    const results = await db.batch(statements);
    if (!results[0].meta.changes)
        throw new AccessError('Your permissions or this record changed. Refresh before continuing.', 409);
    return results;
}
function audit(db: Awaited<ReturnType<typeof adminDb>>, actor: Row, action: string, target: string, before: unknown, after: unknown, guard = '', bindings: unknown[] = []) {
    return db.prepare(`INSERT INTO sentinel_audit (id,actor_id,actor_email,action,target,before_json,after_json,created_at) SELECT ?,?,?,?,?,?,?,? ${guard ? guard + ' AND ' : 'WHERE '}${actorCondition}`).bind(crypto.randomUUID(), actor.id, actor.email, action, target, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, Date.now(), ...bindings, ...actorParams(actor));
}
async function editRow(table: string, key: string, id: string, before: Row, changes: Row, actor: Row, action: string) {
    const db = await adminDb();
    const cols = Object.keys(changes);
    const condition = `${key}=? AND revision=? AND ${actorCondition}`;
    const updated = await db.batch([
        audit(db, actor, action, id, before, changes, `WHERE EXISTS (SELECT 1 FROM ${table} WHERE ${condition})`, [id, before.revision, ...actorParams(actor)]),
        db.prepare(`UPDATE ${table} SET ${cols.map(k => `${k}=?`).join(',')},revision=revision+1 WHERE ${condition}`).bind(...cols.map(k => changes[k]), id, before.revision, ...actorParams(actor)),
    ]);
    if (!updated[1].meta.changes)
        throw new AccessError('This record changed. Refresh before saving again.', 409);
}
function revision(body: Row, row: Row) { if (body.revision !== row.revision)
    throw new AccessError('This record changed. Refresh before saving again.', 409); }
export async function adminAction(body: Row) {
    const actor = await requireAdmin();
    if (!canEdit(actor.role))
        throw new AccessError('Support access is read only.');
    const db = await adminDb();
    const action = body.action;
    const now = Date.now();
    if (action === 'announcement.save') {
        // An empty message clears the banner. Saved and audited together.
        const message = typeof body.message === 'string' ? body.message.trim() : '';
        if (message.length > 280)
            throw new AccessError('Keep the announcement under 280 characters.', 400);
        const tone = body.tone === 'warning' ? 'warning' : 'info';
        const before = await getAnnouncement();
        const write = message
            ? db.prepare(`INSERT INTO sentinel_settings (key,value,updated_at) SELECT 'announcement',?,? WHERE ${actorCondition} ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`).bind(JSON.stringify({ message, tone }), now, ...actorParams(actor))
            : db.prepare(`DELETE FROM sentinel_settings WHERE key='announcement' AND ${actorCondition}`).bind(...actorParams(actor));
        await db.batch([audit(db, actor, message ? 'announcement.saved' : 'announcement.cleared', 'announcement', before, message ? { message, tone } : null), write]);
        return { message: message ? 'Announcement published on the dashboard.' : 'Announcement removed.' };
    }
    if (action === 'market.save') {
        const symbol = safeText(body.symbol, 'Symbol', 30).toUpperCase();
        if (!/^[A-Z0-9]{2,25}USDT$/.test(symbol))
            throw new AccessError('Use a valid USDT perpetual futures symbol.', 400);
        const old = await db.prepare('SELECT * FROM sentinel_markets WHERE symbol=?').bind(symbol).first<Row>();
        const name = safeText(body.name, 'Name', 80), category = safeText(body.category ?? 'Crypto', 'Category', 40), sort = safeInteger(body.sortOrder, 'Order', 0, 10000);
        const frames = JSON.stringify(validateTimeframes(body.timeframes));
        if (!['active', 'paused', 'hidden', 'archived'].includes(body.status))
            throw new AccessError('Invalid market status.', 400);
        if (!old || (old.status !== 'active' && body.status === 'active')) {
            const providerSymbol = marketSymbol(symbol);
            const response = await fetchProviderRequest(`${MARKET_REST}/api/v1/contract/detail/country?symbol=${encodeURIComponent(providerSymbol)}`, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
            if (!response.ok)
                throw new AccessError('The exchange could not verify this futures market. Try again.', 400);
            const result = await response.json() as {
                success?: boolean; code?: number; data?: Row | Row[];
            };
            const contracts = Array.isArray(result.data) ? result.data : result.data ? [result.data] : [];
            const market = contracts.find(x => x.symbol === providerSymbol);
            if (result.success !== true || result.code !== 0 || !market || market.state !== 0 || market.futureType !== 1 || market.quoteCoin !== 'USDT' || market.settleCoin !== 'USDT')
                throw new AccessError('This market is not currently available on the USDT perpetual futures feed.', 400);
        }
        const changes = { name, category, status: body.status, sort_order: sort, timeframes: frames, updated_at: now };
        if (old) {
            revision(body, old);
            await editRow('sentinel_markets', 'symbol', symbol, old, changes, actor, 'market.updated');
        }
        else
            await checkedBatch(db, [db.prepare(`INSERT INTO sentinel_markets (symbol,name,ticker,category,status,sort_order,timeframes,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE ${actorCondition}`).bind(symbol, name, symbol.slice(0, -4), category, body.status, sort, frames, now, ...actorParams(actor)), audit(db, actor, 'market.added', symbol, null, changes)]);
        return { message: old ? 'Market saved. Its history is preserved.' : 'Market added.' };
    }
    if (action === 'plan.save') {
        if (actor.role !== 'owner')
            throw new AccessError('Only the owner can change plans.');
        const old = await db.prepare('SELECT * FROM sentinel_plans WHERE id=?').bind(body.id).first<Row>();
        if (!old)
            throw new AccessError('Plan not found.', 404);
        revision(body, old);
        const price = safeInteger(body.priceCents, 'price', 0, 1000000);
        const limit = body.marketLimit === null ? null : safeInteger(body.marketLimit, 'market limit', 1, 500);
        if (typeof body.social !== 'boolean' || typeof body.enabled !== 'boolean')
            throw new AccessError('Invalid plan settings.', 400);
        const stripe = body.stripePriceId?.trim() || null;
        if (stripe && !/^price_[a-zA-Z0-9]+$/.test(stripe))
            throw new AccessError('Invalid billing price ID.', 400);
        await editRow('sentinel_plans', 'id', old.id, old, { price_cents: price, market_limit: limit, timeframes: JSON.stringify(validateTimeframes(body.timeframes)), social: +body.social, enabled: +body.enabled, stripe_price_id: stripe, updated_at: now }, actor, 'plan.updated');
        return { message: 'Plan saved. Existing billing prices stay unchanged until updated with the payment provider.' };
    }
    if (action === 'user.save') {
        const email = safeText(body.email, 'Email', 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            throw new AccessError('Enter a valid email.', 400);
        const old = body.id ? await db.prepare('SELECT * FROM sentinel_users WHERE id=?').bind(body.id).first<Row>() : null;
        if (body.id && !old)
            throw new AccessError('Account not found.', 404);
        if (old) {
            revision(body, old);
            if (email !== old.email)
                throw new AccessError('A verified account email cannot be changed here.', 400);
        }
        if (!['owner', 'admin', 'support', 'user'].includes(body.role) || !['active', 'suspended'].includes(body.status))
            throw new AccessError('Invalid account settings.', 400);
        if (body.role === 'owner' && old?.role !== 'owner')
            throw new AccessError('Ownership cannot be assigned here.');
        if (old?.role === 'owner' && (body.role !== 'owner' || body.status !== 'active'))
            throw new AccessError('The owner account must remain active.');
        if (actor.role !== 'owner' && ((old?.role ?? 'user') !== 'user' || body.role !== 'user'))
            throw new AccessError('Only the owner can manage staff access.');
        let grant: string | null = null, end: number | null = null, reason: string | null = null;
        if (body.grantPlan) {
            if (!['Starter', 'Plus', 'Pro'].includes(body.grantPlan))
                throw new AccessError('Invalid complimentary plan.', 400);
            grant = body.grantPlan;
            end = old && body.grantPlan === old.grant_plan && body.grantUntil === old.grant_until ? old.grant_until : safeInteger(body.grantUntil, 'expiry', now + 60000, now + 366 * 86400000);
            reason = safeText(body.grantReason, 'Complimentary access reason', 300);
        }
        const changes = { name: safeText(body.name, 'Name', 100), role: body.role, status: body.status, grant_plan: grant, grant_until: end, grant_reason: reason };
        if (old)
            await editRow('sentinel_users', 'id', old.id, old, changes, actor, 'account.updated');
        else {
            const id = crypto.randomUUID();
            await checkedBatch(db, [db.prepare(`INSERT INTO sentinel_users (id,email,name,role,status,created_at,grant_plan,grant_until,grant_reason) SELECT ?,?,?,?,?,?,?,?,? WHERE ${actorCondition}`).bind(id, email, changes.name, changes.role, changes.status, now, grant, end, reason, ...actorParams(actor)), audit(db, actor, 'account.added', id, null, { email, ...changes })]);
        }
        return { message: old ? 'Account access saved.' : 'Account added. Access becomes available when this person signs in.' };
    }
    if (action === 'strategy.save') {
        let parameters;
        try {
            parameters = validateParameters(body.parameters);
        }
        catch (e) {
            throw new AccessError((e as Error).message, 400);
        }
        const name = safeText(body.name, 'Strategy name', 80), note = safeText(body.note, 'Change note', 500);
        const old = body.id ? await db.prepare('SELECT * FROM sentinel_strategies WHERE id=?').bind(body.id).first<Row>() : null;
        if (body.id && !old)
            throw new AccessError('Draft not found.', 404);
        if (old) {
            if (old.status !== 'draft')
                throw new AccessError('Published settings are immutable. Create a new draft.', 400);
            revision(body, old);
            await editRow('sentinel_strategies', 'id', old.id, old, { name, parameters: JSON.stringify(parameters), note, preview_revision: null, preview_at: null }, actor, 'strategy.draft_saved');
            return { message: 'Draft saved. Live readings are unchanged.', id: old.id };
        }
        const id = `draft-${crypto.randomUUID()}`;
        await checkedBatch(db, [db.prepare(`INSERT INTO sentinel_strategies (id,name,parameters,status,created_by,created_at,note) SELECT ?,?,?,?,?,?,? WHERE ${actorCondition}`).bind(id, name, JSON.stringify(parameters), 'draft', actor.id, now, note, ...actorParams(actor)), audit(db, actor, 'strategy.draft_created', id, null, { name, parameters, note })]);
        return { message: 'Draft saved. Live readings are unchanged.', id };
    }
    if (action === 'strategy.preview') {
        const row = await db.prepare('SELECT * FROM sentinel_strategies WHERE id=?').bind(body.id).first<Row>();
        if (!row)
            throw new AccessError('Save a draft before previewing.', 400);
        revision(body, row);
        const symbol = safeText(body.symbol, 'Market', 30), interval = body.interval as Timeframe;
        const markets = await listMarkets();
        if (!markets.some(m => m.symbol === symbol) || !Object.hasOwn(INTERVAL_MS, interval))
            throw new AccessError('Choose a valid market and timeframe.', 400);
        const cfg = { version: row.id, name: row.name, parameters: validateParameters(JSON.parse(row.parameters)), publishedAt: 0 };
        const duration = INTERVAL_MS[interval], boundary = Math.floor(now / duration) * duration;
        const candles = await fetchClosedCandles(symbol, interval, boundary - 1000 * duration, now, true);
        const result = replayTrendCandles(createTrendMemory(cfg), candles, symbol, interval, now);
        const live = await db.prepare("SELECT s.* FROM sentinel_strategies s JOIN sentinel_state a ON s.id=a.live_version WHERE a.id='global'").first<Row>();
        const baseline = replayTrendCandles(createTrendMemory({ version: live!.id, name: live!.name, parameters: JSON.parse(live!.parameters), publishedAt: 0 }), candles, symbol, interval, now);
        if (row.status === 'draft')
            await db.prepare("UPDATE sentinel_strategies SET preview_revision=revision,preview_at=? WHERE id=? AND revision=? AND status='draft' AND " + actorCondition).bind(now, row.id, row.revision, ...actorParams(actor)).run();
        return { message: 'Preview complete. No shared signal history was changed.', preview: { symbol, interval, candles: candles.length, state: result.memory.state, changes: result.events.length, liveState: baseline.memory.state, liveChanges: baseline.events.length, from: candles[0]?.openTime, to: candles.at(-1)?.closeTime, events: result.events.slice(-12) } };
    }
    if (action === 'strategy.publish') {
        if (actor.role !== 'owner')
            throw new AccessError('Only the owner can apply a strategy.');
        const source = await db.prepare('SELECT * FROM sentinel_strategies WHERE id=?').bind(body.id).first<Row>();
        if (!source)
            throw new AccessError('Strategy not found.', 404);
        revision(body, source);
        if (source.status === 'draft' && source.preview_revision !== source.revision)
            throw new AccessError('Preview this saved draft before applying it.', 400);
        const state = await db.prepare("SELECT * FROM sentinel_state WHERE id='global'").first<Row>();
        if (body.liveRevision !== state!.revision)
            throw new AccessError('Live settings changed. Refresh before applying.', 409);
        const id = `sentinel-${now}-${crypto.randomUUID().slice(0, 8)}`;
        const name = source.status === 'draft' ? source.name : `Restored ${source.name}`;
        const guard = "WHERE EXISTS (SELECT 1 FROM sentinel_state WHERE id='global' AND revision=?) AND EXISTS (SELECT 1 FROM sentinel_strategies WHERE id=? AND revision=?) AND " + actorCondition;
        const params = [state!.revision, source.id, source.revision, ...actorParams(actor)];
        const results = await db.batch([
            db.prepare(`INSERT INTO sentinel_strategies (id,name,parameters,status,created_by,created_at,published_at,note) SELECT ?,?,?,?,?,?,?,? ${guard}`).bind(id, name, source.parameters, 'published', actor.id, now, now, source.status === 'draft' ? source.note : `Restored settings from ${source.id}`, ...params),
            audit(db, actor, 'strategy.published', id, { version: state!.live_version }, { version: id, source: source.id }, 'WHERE EXISTS (SELECT 1 FROM sentinel_strategies WHERE id=?)', [id]),
            db.prepare("UPDATE sentinel_state SET live_version=?,revision=revision+1 WHERE id='global' AND revision=? AND EXISTS (SELECT 1 FROM sentinel_strategies WHERE id=?)").bind(id, state!.revision, id),
        ]);
        if (!results[2].meta.changes)
            throw new AccessError('Settings changed. Refresh and try again.', 409);
        return { message: 'Signal settings applied. New readings use this version; earlier history is preserved.' };
    }
    throw new AccessError('Unknown admin action.', 400);
}
export async function adminSnapshot(query: URLSearchParams) {
    const actor = await requireAdmin(), db = await adminDb();
    const page = Math.floor(Math.max(0, Math.min(10000, Number(query.get('page')) || 0))), q = (query.get('q') ?? '').slice(0, 100), symbol = (query.get('symbol') ?? '').slice(0, 30), interval = (query.get('interval') ?? '').slice(0, 10), version = (query.get('version') ?? '').slice(0, 100);
    const where = 'WHERE (email LIKE ? OR name LIKE ?)';
    const search = `%${q}%`;
    const [markets, plans, users, total, strategies, state, audits, events, health, counts, revenue, announcement] = await Promise.all([
        listMarkets(true), listPlans(), db.prepare(`SELECT * FROM sentinel_users ${where} ORDER BY created_at DESC LIMIT 50 OFFSET ?`).bind(search, search, page * 50).all<Row>(),
        db.prepare(`SELECT COUNT(*) count FROM sentinel_users ${where}`).bind(search, search).first<Row>(),
        db.prepare('SELECT * FROM sentinel_strategies ORDER BY created_at DESC LIMIT 100').all<Row>(), db.prepare("SELECT * FROM sentinel_state WHERE id='global'").first<Row>(),
        db.prepare('SELECT * FROM sentinel_audit ORDER BY created_at DESC LIMIT 100').all<Row>(),
        db.prepare("SELECT * FROM trend_events WHERE version LIKE ? AND (?='' OR symbol=?) AND (?='' OR interval=?) AND (?='' OR version=?) ORDER BY confirmed_at DESC LIMIT 100").bind(storageKey('%'), symbol, symbol, interval, interval, version, storageKey(version)).all<Row>(),
        db.prepare('SELECT * FROM sentinel_feed_health WHERE symbol LIKE ? ORDER BY checked_at DESC LIMIT 500').bind(storageKey('%')).all<Row>(),
        db.prepare("SELECT COUNT(*) users,SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) active,SUM(CASE WHEN billing_status='active' AND period_end>? THEN 1 ELSE 0 END) paid,SUM(CASE WHEN grant_until>? THEN 1 ELSE 0 END) complimentary FROM sentinel_users").bind(Date.now(), Date.now()).first<Row>(),
        db.prepare("SELECT COALESCE(SUM(amount_cents),0) cents FROM sentinel_billing_events WHERE type='invoice.paid' AND currency='usd' AND created_at>=?").bind(Date.now() - 30 * 86400000).first<Row>(),
        getAnnouncement(),
    ]);
    return { actor: { name: actor.name, email: actor.email, role: actor.role }, markets, plans, users: actor.role === 'support' ? users.results.map(u => ({ id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, auth_id: !!u.auth_id, last_seen: u.last_seen, billing_plan: u.billing_plan, billing_status: u.billing_status, period_end: u.period_end, grant_plan: u.grant_plan, grant_until: u.grant_until })) : users.results, userTotal: total!.count, page, strategies: actor.role === 'support' ? [] : strategies.results.map(s => ({ ...s, parameters: JSON.parse(s.parameters) })), state, audits: actor.role === 'support' ? [] : audits.results, events: events.results.map(e => JSON.parse(e.payload)), health: health.results.map((h): Row => ({ ...h, symbol: h.symbol.slice(storageKey('').length), message: /binance|mexc|https?:\/\//i.test(h.message ?? '') ? 'The chart feed is temporarily unavailable.' : h.message })), counts: { ...counts, paymentsCents: actor.role === 'support' ? 0 : revenue!.cents }, billing: { connected: !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_WEBHOOK_SECRET, provider: 'Stripe' }, announcement, generatedAt: Date.now() };
}
