import { STARTER_TIMEFRAMES } from './config.ts';
import type { AccessProfile, ManagedPlan } from './admin-types';
// Deployment-specific values come from the server environment (see .env.example).
// An unset owner never matches: the reserved .invalid domain cannot be verified.
export const OWNER_EMAIL = (process.env.SENTINEL_OWNER_EMAIL || 'owner@example.invalid').trim().toLowerCase();
export const SITE_ORIGIN = (process.env.SENTINEL_ORIGIN || 'http://127.0.0.1:8787').replace(/\/+$/, '');
export class AccessError extends Error {
    status: number;
    constructor(message: string, status = 403) { super(message); this.status = status; }
}
export function requireMutationOrigin(request: Request) {
    if (request.headers.get('Origin') !== SITE_ORIGIN || request.headers.get('X-Sentinel-Request') !== 'admin' || !request.headers.get('Content-Type')?.startsWith('application/json'))
        throw new AccessError('This action must come from Sentinel.');
}
export function resolveAccess(user: Record<string, any> | null, plans: ManagedPlan[], now = Date.now()): AccessProfile {
    const base: AccessProfile = { id: user?.id ?? null, name: user?.name ?? null, role: user?.role ?? 'user', status: user?.status ?? 'anonymous', plan: null, source: 'none', expiresAt: null, marketLimit: 0, timeframes: [], social: false };
    if (!user)
        return { ...base, source: 'preview', marketLimit: 1, timeframes: ['1h'] };
    if (user.status !== 'active')
        return base;
    if (user.role === 'owner' || user.role === 'admin' || user.role === 'support')
        return { ...base, plan: 'Pro', source: 'staff', marketLimit: 500, timeframes: ['1m', '5m', '15m', '30m', '1h', '4h', '12h', '1d'], social: true };
    let id: string | null = null, source: AccessProfile['source'] = 'none', end: number | null = null;
    if (user.grant_plan && user.grant_until > now) {
        id = user.grant_plan;
        source = 'complimentary';
        end = user.grant_until;
    }
    else if (user.billing_plan && ['active', 'trialing'].includes(user.billing_status) && user.period_end > now) {
        id = user.billing_plan;
        source = 'subscription';
        end = user.period_end;
    }
    else if (user.trial_until > now) {
        id = 'Starter';
        source = 'trial';
        end = user.trial_until;
    }
    const p = plans.find(x => x.id === id);
    return p ? { ...base, plan: p.id, source, expiresAt: end, marketLimit: p.marketLimit ?? 500, timeframes: p.timeframes, social: p.social } : base;
}
export function canEdit(role: string) { return role === 'owner' || role === 'admin'; }
export function validateTimeframes(value: unknown): string[] {
    const all = ['1m', '5m', '15m', '30m', '1h', '4h', '12h', '1d'];
    if (!Array.isArray(value) || !value.length || value.length > 8 || new Set(value).size !== value.length || value.some(x => !all.includes(x)))
        throw new AccessError('Choose valid timeframes.', 400);
    return value;
}
export function safeText(value: unknown, label: string, max = 100) { if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    throw new AccessError(`${label} is required (up to ${max} characters).`, 400); return value.trim(); }
export function safeInteger(value: unknown, label: string, min: number, max: number) { if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
    throw new AccessError(`Invalid ${label}.`, 400); return value; }
