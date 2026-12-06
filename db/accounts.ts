import { adminDb, listMarkets, listPlans, publishedStrategy, getAnnouncement, type Row } from './admin-store';
import { getUser } from '../app/identity';
import { AccessError, OWNER_EMAIL, resolveAccess } from '../lib/access-policy';
import type { Timeframe } from '../lib/config';
import type { RuntimeCatalog } from '../lib/admin-types';
export async function currentAccount() {
    const identity = await getUser();
    if (!identity)
        return null;
    const db = await adminDb();
    const email = identity.email.trim().toLowerCase(), now = Date.now();
    let user = await db.prepare('SELECT * FROM sentinel_users WHERE auth_id=?').bind(identity.id).first<Row>();
    if (!user) {
        const id = crypto.randomUUID();
        await db.prepare(`INSERT INTO sentinel_users (id,auth_id,email,name,created_at,last_seen,trial_until) VALUES (?,?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET auth_id=excluded.auth_id,name=excluded.name,last_seen=excluded.last_seen WHERE sentinel_users.auth_id IS NULL`).bind(id, identity.id, email, identity.fullName ?? email, now, now, now + 7 * 86400000).run();
        user = await db.prepare('SELECT * FROM sentinel_users WHERE auth_id=?').bind(identity.id).first<Row>();
        if (!user)
            throw new AccessError('This email is already linked to another sign-in. Contact support.');
    }
    if (email === OWNER_EMAIL) {
        await db.batch([
            db.prepare("INSERT INTO sentinel_audit (id,actor_id,actor_email,action,target,after_json,created_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM sentinel_state WHERE id='global' AND owner_id IS NULL)").bind(crypto.randomUUID(), user.id, email, 'owner.initialized', user.id, JSON.stringify({ role: 'owner' }), now),
            db.prepare("UPDATE sentinel_users SET role='owner',status='active',revision=revision+1 WHERE id=? AND EXISTS (SELECT 1 FROM sentinel_state WHERE id='global' AND owner_id IS NULL)").bind(user.id),
            db.prepare("UPDATE sentinel_state SET owner_id=? WHERE id='global' AND owner_id IS NULL AND EXISTS (SELECT 1 FROM sentinel_users WHERE id=? AND role='owner')").bind(user.id, user.id),
        ]);
        user = await db.prepare('SELECT * FROM sentinel_users WHERE id=?').bind(user.id).first<Row>();
    }
    if (!user)
        throw new AccessError('Account unavailable.', 503);
    if (!user.last_seen || user.last_seen < now - 300000)
        await db.prepare('UPDATE sentinel_users SET last_seen=? WHERE id=?').bind(now, user.id).run();
    return user;
}
export async function requireAdmin(ownerOnly = false) { const user = await currentAccount(); if (!user)
    throw new AccessError('Sign in to continue.', 401); if (user.status !== 'active' || !['owner', 'admin', 'support'].includes(user.role) || (ownerOnly && user.role !== 'owner'))
    throw new AccessError('You do not have permission for this action.'); return user; }
export async function runtimeCatalog(): Promise<RuntimeCatalog> { const [user, markets, plans, strategy, announcement] = await Promise.all([currentAccount(), listMarkets(), listPlans(), publishedStrategy(), getAnnouncement()]); return { markets: markets.filter(m => m.status !== 'hidden'), plans, strategy, access: resolveAccess(user, plans), billingConnected: !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_WEBHOOK_SECRET, announcement }; }
export async function requireMarketAccess(symbol: string, interval: Timeframe, social = false) {
    const [user, markets, plans] = await Promise.all([currentAccount(), listMarkets(), listPlans()]);
    const access = resolveAccess(user, plans);
    const visible = markets.filter(m => m.status === 'active');
    const market = visible.find(m => m.symbol === symbol);
    if (!market)
        throw new AccessError('This market is paused or unavailable.', 404);
    if (!access.timeframes.includes(interval) || !market.timeframes.includes(interval) || visible.findIndex(m => m.symbol === symbol) >= access.marketLimit || (social && !access.social))
        throw new AccessError(user ? 'Your current access does not include this reading.' : 'Sign in to start your Sentinel trial.', user ? 403 : 401);
    return { access, market };
}
