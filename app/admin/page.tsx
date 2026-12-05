import type { Metadata } from 'next';
import { requireUser } from '../identity';
import { adminSnapshot } from '../../db/admin-actions';
import { AccessError } from '../../lib/access-policy';
import AdminPanel from '../../components/admin-panel';
import { Brand } from '../../components/primitives';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin · Sentinel', robots: { index: false, follow: false } };
export default async function Admin() {
    await requireUser('/admin');
    let data;
    try {
        data = await adminSnapshot(new URLSearchParams());
    }
    catch (e) {
        return <main className="auth-page"><Brand /><section className="auth-card"><h1>{e instanceof AccessError ? 'Admin access required' : 'Admin is reconnecting'}</h1><p>{e instanceof AccessError ? e.message : 'Saved records could not load. Please try again.'}</p><a href="/account" className="primary-button">Your account</a><a href="/admin" className="secondary-button">Retry</a></section></main>;
    }
    return <AdminPanel initial={data}/>;
}
