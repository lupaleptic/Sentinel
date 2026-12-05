"use client";
import type { MembershipTier } from '../lib/config';
import { TF_LABEL } from '../lib/config';
import { useRuntime } from './runtime-provider';
export function SettingsPage({ sampleSocial, onSampleSocialChange, accountName }: {
    tier: MembershipTier;
    onTierChange: (tier: MembershipTier) => void;
    sampleSocial: boolean;
    onSampleSocialChange: (enabled: boolean) => void;
    accountName: string | null;
}) {
    const { plans, access, billingConnected } = useRuntime();
    return <div className="page-inner settings-page"><header className="page-heading"><h1>Settings</h1><p>Your membership, Social Pulse and account.</p></header><div className="settings-grid"><section className="settings-section settings-membership"><h2>Membership</h2><p>{access.source === 'staff' ? 'Staff access includes all markets and timeframes.' : `${access.plan ?? 'Preview'} · ${access.source}`}{access.expiresAt ? ` · Ends ${new Date(access.expiresAt).toLocaleDateString()}` : ''}</p><div className="plans">{plans.filter(p => p.enabled).map(p => <article className={`plan ${access.plan === p.id ? 'selected' : ''}`} key={p.id}><div><div className="plan-heading"><strong>{p.id}</strong><span>${(p.priceCents / 100).toFixed(2)}<small>/month</small></span></div><p>{p.marketLimit ?? 'All'} markets · {p.timeframes.map(t => TF_LABEL[t]).join(', ')}{p.social ? ' · Social Pulse' : ''}</p></div></article>)}</div><p>{billingConnected ? 'Choose or manage a subscription from your account.' : 'Paid subscriptions will be available when billing is connected.'}</p><a className="secondary-button" href={accountName ? '/account' : '/login'}>{accountName ? 'Manage membership' : 'Sign in for a 7-day Starter trial'}</a></section><section className="settings-section"><h2>Social Pulse</h2><p>Live activity requires a connected data provider. Sample data is for exploring the interface.</p><label className="toggle-row"><span>Show sample social data</span><input type="checkbox" checked={sampleSocial} onChange={e => onSampleSocialChange(e.target.checked)} disabled={!access.social}/></label></section><section className="settings-section settings-account"><h2>Account</h2><p>{accountName ? `Signed in as ${accountName}.` : 'Sign in to start your Sentinel trial.'}</p><a className="secondary-button" href={accountName ? '/account' : '/login'}>{accountName ? 'Open account' : 'Log in'}</a>{access.role !== 'user' && <a className="secondary-button" href="/admin">Open admin</a>}</section></div></div>;
}
