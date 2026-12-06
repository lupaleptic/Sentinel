"use client";
import { useState } from 'react';
import type { ManagedPlan } from '../lib/admin-types';
export function AccountActions({ plans, connected, customer, staff, suspended, chosen }: {
    plans: ManagedPlan[];
    connected: boolean;
    customer: boolean;
    staff: boolean;
    suspended: boolean;
    chosen?: string;
}) {
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    async function act(action: string, plan?: string) { if (busy)
        return; setBusy(true); setError(''); try {
        const r = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sentinel-Request': 'admin' }, body: JSON.stringify({ action, plan }) });
        const result = await r.json() as {
            error: string;
            url: string;
        };
        if (!r.ok)
            throw new Error(result.error);
        const url = new URL(result.url);
        if (!['checkout.stripe.com', 'billing.stripe.com'].includes(url.hostname) || url.protocol !== 'https:')
            throw new Error('Invalid billing destination.');
        window.location.assign(url.href);
    }
    catch (e) {
        setError((e as Error).message);
        setBusy(false);
    } }
    return <div className="account-billing">{error && <p role="alert">{error}</p>}{customer && <button className="secondary-button" disabled={busy || !connected} onClick={() => void act('portal')}>Manage billing</button>}{!staff && plans.filter(p => p.enabled).map(p => <button key={p.id} className={p.id === chosen ? "primary-button" : "secondary-button"} disabled={busy || !connected || !p.stripePriceId || suspended} onClick={() => void act('checkout', p.id)}>{p.id} · ${(p.priceCents / 100).toFixed(2)} / month</button>)}{!connected && <p className="account-note">Payments are not connected yet. Existing trial and complimentary access remain available until their expiry.</p>}</div>;
}
