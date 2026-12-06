"use client";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from 'react';
import { Brand, Dialog, Icon } from './primitives';
import { DEFAULT_NAME, DEFAULT_PARAMETERS, PARAMETER_GROUPS, validateParameters } from '../lib/strategy-config';
import { TF_LABEL, TIMEFRAMES, type Timeframe } from '../lib/config';
import type { adminSnapshot } from '../db/admin-actions';
import type { DbRow } from '../lib/admin-types';
import './admin.css';
type Snapshot = Awaited<ReturnType<typeof adminSnapshot>>;
type Data = Omit<Snapshot, 'strategies' | 'counts' | 'users'> & {
    strategies: Row[];
    counts: Row;
    users: Row[];
};
type Row = DbRow;
const frames = TIMEFRAMES;
const date = (v: number | null | undefined) => v ? new Date(v).toLocaleString() : 'Not recorded';
const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
const localDate = (v: number | null) => v ? new Date(v - new Date(v).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
function Field({ label, children }: {
    label: string;
    children: ReactNode;
}) { return <label className="admin-field"><span>{label}</span>{children}</label>; }
function FramePicker({ value, onChange }: {
    value: string[];
    onChange: (value: Timeframe[]) => void;
}) { return <fieldset className="admin-frames"><legend>Timeframes</legend>{frames.map(tf => <label key={tf}><input type="checkbox" checked={value.includes(tf)} onChange={e => onChange(frames.filter(x => x === tf ? e.target.checked : value.includes(x)))}/>{TF_LABEL[tf]}</label>)}</fieldset>; }
function Badge({ children }: {
    children: ReactNode;
}) { return <span className="admin-badge">{children}</span>; }
function Empty({ children }: {
    children: ReactNode;
}) { return <p className="admin-empty">{children}</p>; }
export default function AdminPanel({ initial }: {
    initial: Data;
}) {
    const [data, setData] = useState(initial), [tab, setTab] = useState('Overview'), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
    const [query, setQuery] = useState(''), [page, setPage] = useState(0), [filters, setFilters] = useState({ symbol: '', interval: '', version: '' });
    const [editor, setEditor] = useState<{
        kind: 'market' | 'user' | 'plan';
        value: Row;
    } | null>(null);
    const [draft, setDraft] = useState<Row | null>(null), [preview, setPreview] = useState<Row | null>(null), [previewMarket, setPreviewMarket] = useState(initial.markets[0]?.symbol ?? 'BTCUSDT'), [previewFrame, setPreviewFrame] = useState<Timeframe>('1h');
    const [confirm, setConfirm] = useState<Row | null>(null), [auditRow, setAuditRow] = useState<Row | null>(null);
    const owner = data.actor.role === 'owner', support = data.actor.role === 'support', editable = !support;
    const live = data.strategies.find(s => s.id === data.state!.live_version);
    async function refresh(nextPage = page, nextFilters = filters) {
        const r = await fetch('/api/admin?' + new URLSearchParams({ q: query, page: String(nextPage), ...nextFilters }), { cache: 'no-store' });
        const body = await r.json() as Data & {
            error?: string;
        };
        if (!r.ok)
            throw new Error(body.error || 'Admin data could not refresh.');
        setData(body);
        return body as Data;
    }
    async function run(body: Row, after?: (result: Row, next: Data) => void) {
        if (busy)
            return;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            const r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sentinel-Request': 'admin' }, body: JSON.stringify(body) });
            const result = await r.json() as Row;
            if (!r.ok)
                throw new Error(result.error || 'The action could not be saved.');
            setMessage(result.message);
            const next = await refresh();
            after?.(result, next);
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setBusy(false);
        }
    }
    async function reload() { if (busy)
        return; setBusy(true); setError(''); try {
        await refresh();
        setMessage('Admin data refreshed.');
    }
    catch (e) {
        setError((e as Error).message);
    }
    finally {
        setBusy(false);
    } }
    function openDraft(source: Row) { setDraft({ name: source.name + ' draft', note: '', parameters: { ...source.parameters } }); setPreview(null); setTab('Indicators'); }
    function changeParameter(key: string, value: number | boolean | string) { setDraft(d => d ? { ...d, dirty: true, parameters: { ...d.parameters, [key]: value } } : d); setPreview(null); }
    function saveEditor(e: FormEvent) { e.preventDefault(); if (!editor)
        return; let body: Row = { ...editor.value, action: editor.kind + '.save' }; if (editor.kind === 'user')
        body = { ...body, grantUntil: body.grantPlan ? new Date(body.grantDate).getTime() : null }; void run(body, () => setEditor(null)); }
    const tabs = support ? ['Overview', 'Users', 'Signals', 'Health'] : ['Overview', 'Projects', 'Users', 'Plans', 'Indicators', 'Signals', 'Health', 'Activity'];
    return <main className="sentinel-admin"><a className="skip-link" href="#admin-content">Skip to admin content</a>
  <header className="admin-header"><Link href="/" aria-label="Sentinel dashboard"><Brand /></Link><div><Badge>{data.actor.role}</Badge><Link href="/">Open dashboard <Icon name="arrow"/></Link></div></header>
  <div className="admin-layout"><aside className="admin-nav"><p className="admin-eyebrow">CONTROL ROOM</p><nav aria-label="Administration">{tabs.map(t => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setMessage(''); setError(''); }}>{t}<span>↗</span></button>)}</nav><div className="admin-identity"><span>{data.actor.name}</span><small>{data.actor.email}</small><a href="/account">Account settings</a></div></aside>
  <section className="admin-content" id="admin-content"><div className="admin-title"><div><p className="admin-eyebrow">SENTINEL / ADMIN</p><h1>{tab}</h1><p>{({ Overview: 'A clear view of accounts, markets and operations.', Projects: 'Choose the markets Sentinel follows.', Users: 'Manage accounts and the access each person receives.', Plans: 'Set prices and what each membership includes.', Indicators: 'Tune a saved draft, preview it, then apply it.', Signals: 'A permanent record of confirmed market changes.', Health: 'Check the last recorded state of your data connections.', Activity: 'See who changed what and when.' } as Row)[tab]}</p></div><button className="admin-button" disabled={busy} onClick={() => void reload()}><Icon name="refresh"/>{busy ? 'Working…' : 'Refresh'}</button></div>
   <div aria-live="polite">{message && <p className="admin-notice">{message}</p>}{error && <p className="admin-error" role="alert">{error}</p>}</div>
   {tab === 'Overview' && <><div className="admin-stats"><article><small>Total accounts</small><strong>{data.counts.users ?? 0}</strong><span>{data.counts.active ?? 0} active</span></article><article><small>Paid subscribers</small><strong>{data.counts.paid ?? 0}</strong><span>Active billing periods</span></article><article><small>Complimentary access</small><strong>{data.counts.complimentary ?? 0}</strong><span>Unexpired grants</span></article>{!support && <article><small>Payments · last 30 days</small><strong>{money(data.counts.paymentsCents ?? 0)}</strong><span>USD payments received, before refunds</span></article>}</div>
    <div className="admin-two"><article className="admin-card"><h2>Market coverage</h2><strong className="admin-big">{data.markets.filter(m => m.status === 'active').length}<small> active markets</small></strong><p>{data.markets.filter(m => m.status === 'paused').length} paused · {data.markets.filter(m => m.status === 'archived').length} archived</p>{editable && <button className="admin-button" onClick={() => setTab('Projects')}>Manage projects</button>}</article><article className="admin-card"><h2>Current signal settings</h2><p>{live?.name ?? data.state?.live_version}</p><code>{data.state?.live_version}</code>{editable && <button className="admin-button" onClick={() => setTab('Indicators')}>Review indicators</button>}</article></div>
    {!support && <article className="admin-card"><h2>Subscriptions</h2><Badge>{data.billing.connected ? 'Billing configured' : 'Payments disconnected'}</Badge><p>{data.billing.connected ? 'Membership is updated from verified payment events.' : 'Checkout becomes available after Stripe and the plan prices are connected. You can grant complimentary access now.'}</p><p>New self-registered accounts receive a 7-day Starter trial. Staff access and complimentary access are recorded separately from paid subscriptions.</p></article>}
    <AnnouncementCard key={data.announcement?.updatedAt ?? 0} value={data.announcement ?? null} editable={editable} busy={busy} onSave={(message, tone) => void run({ action: 'announcement.save', message, tone })} />
   </>}
   {tab === 'Projects' && <><div className="admin-toolbar"><span>{data.markets.length} projects · USDT perpetual futures</span><button className="admin-button primary" disabled={!editable || busy} onClick={() => setEditor({ kind: 'market', value: { symbol: '', name: '', category: 'Crypto', status: 'active', sortOrder: data.markets.length, timeframes: frames } })}>Add project</button></div><div className="admin-table-wrap"><table><thead><tr><th>Project</th><th>Status</th><th>Category</th><th>Order</th><th>Timeframes</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{data.markets.map(m => <tr key={m.symbol}><td><strong>{m.name}</strong><small>{m.symbol}</small></td><td><Badge>{m.status}</Badge></td><td>{m.category}</td><td>{m.sortOrder}</td><td>{m.timeframes.join(', ')}</td><td><button className="admin-button" onClick={() => setEditor({ kind: 'market', value: { ...m } })}>Edit</button></td></tr>)}</tbody></table></div><p className="admin-footnote">Order controls which active markets are included in plans with a market limit. Pausing, hiding or archiving a project preserves its history. Archive removes it from the dashboard.</p></>}
   {tab === 'Users' && <><form className="admin-toolbar" onSubmit={async (e) => { e.preventDefault(); setPage(0); setBusy(true); try {
            await refresh(0);
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setBusy(false);
        } }}><input aria-label="Search accounts" placeholder="Search name or email" value={query} onChange={e => setQuery(e.target.value)}/><button className="admin-button" disabled={busy}>Search</button>{editable && <button type="button" className="admin-button primary" onClick={() => setEditor({ kind: 'user', value: { email: '', name: '', role: 'user', status: 'active', grantPlan: '', grantDate: '', grantReason: '' } })}>Add account</button>}</form>
    <div className="admin-table-wrap"><table><thead><tr><th>Account</th><th>Role / status</th><th>Billing</th><th>Complimentary</th><th>Last seen</th><th><span className="sr-only">Edit</span></th></tr></thead><tbody>{data.users.map(u => <tr key={u.id}><td><strong>{u.name}</strong><small>{u.email}</small>{!u.auth_id && <small>Awaiting first sign-in</small>}</td><td><Badge>{u.role}</Badge><small>{u.status}</small></td><td>{u.billing_plan ?? 'No paid plan'}<small>{u.billing_status}</small>{u.period_end && <small>Until {date(u.period_end)}</small>}</td><td>{u.grant_plan ?? 'None'}{u.grant_until && <small>Until {date(u.grant_until)}</small>}</td><td>{date(u.last_seen)}</td><td>{editable && (owner || u.role === 'user') && <button className="admin-button" onClick={() => setEditor({ kind: 'user', value: { ...u, grantPlan: u.grant_plan ?? '', grantDate: localDate(u.grant_until), grantReason: u.grant_reason ?? '' } })}>Edit</button>}</td></tr>)}</tbody></table>{!data.users.length && <Empty>No accounts match this search.</Empty>}</div>
    <div className="admin-toolbar"><span>{data.userTotal} accounts · page {page + 1}</span>{[-1, 1].map(n => <button className="admin-button" key={n} disabled={busy || (n < 0 ? page === 0 : (page + 1) * 50 >= data.userTotal)} onClick={async () => { const p = page + n; setBusy(true); try {
            await refresh(p);
            setPage(p);
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setBusy(false);
        } }}>{n < 0 ? 'Previous' : 'Next'}</button>)}</div>
   </>}
   {tab === 'Plans' && <><div className="admin-three">{data.plans.map(p => <article className="admin-card" key={p.id}><Badge>{p.enabled ? 'Available' : 'Closed to new subscriptions'}</Badge><h2>{p.id}</h2><strong className="admin-big">{money(p.priceCents)}<small> / month</small></strong><p>{p.marketLimit ?? 'All'} active markets</p><p>{p.timeframes.map(t => TF_LABEL[t]).join(', ')}</p><p>Social Pulse: {p.social ? 'Included' : 'Excluded'}</p><p>{p.stripePriceId ? 'Billing price linked' : 'No billing price linked'}</p><button className="admin-button" disabled={!owner || busy} onClick={() => setEditor({ kind: 'plan', value: { ...p } })}>Edit plan</button></article>)}</div><p className="admin-footnote">Plan access changes apply to existing members. Price changes apply to new checkout sessions; existing Stripe subscriptions retain their agreed price.</p><article className="admin-card"><h2>Billing connection</h2><Badge>{data.billing.connected ? 'Configured' : 'Disconnected'}</Badge><p>Connect a Stripe account using STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in the site’s environment settings, then link a monthly USD price to each plan above.</p><p>Webhook endpoint: <code>/api/billing/webhook</code></p><p>Events: customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid.</p></article></>}
   {tab === 'Indicators' && <>
    <article className="admin-card admin-live"><div><Badge>Live</Badge><h2>{live?.name}</h2><code>{data.state!.live_version}</code><p>Applied {live?.published_at ? date(live.published_at) : 'as the original Sentinel setup'}. Everyone uses this version.</p></div><button className="admin-button primary" disabled={!editable || busy} onClick={() => live && openDraft(live)}>Create draft from live</button></article>
    <div className="admin-toolbar"><span>{DEFAULT_NAME} is a permanent copy of the default settings.</span><button className="admin-button" disabled={!editable || busy} onClick={() => openDraft({ name: DEFAULT_NAME, parameters: DEFAULT_PARAMETERS })}>Draft from defaults</button></div>
    {draft && <form className="admin-card admin-draft" onSubmit={e => { e.preventDefault(); try {
                validateParameters(draft.parameters);
                void run({ action: 'strategy.save', ...draft }, (result, next) => { const saved = next.strategies.find(s => s.id === result.id); setDraft(saved ?? null); setPreview(null); });
            }
            catch (e) {
                setError((e as Error).message);
            } }}>
     <div className="admin-toolbar"><h2>{draft.id ? 'Edit draft' : 'New draft'}</h2><Badge>{draft.dirty ? 'Unsaved edits' : draft.id ? 'Saved draft' : 'Unsaved'}</Badge><button type="button" className="admin-button" onClick={() => { setDraft({ ...draft, parameters: { ...DEFAULT_PARAMETERS }, dirty: true }); setPreview(null); }}>Reset all to defaults</button></div>
     <div className="admin-two"><Field label="Draft name"><input required maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value, dirty: true })}/></Field><Field label="Reason for this change"><input required maxLength={500} value={draft.note} onChange={e => setDraft({ ...draft, note: e.target.value, dirty: true })}/></Field></div>
     <div className="admin-two">{PARAMETER_GROUPS.map(group => <fieldset className="admin-parameter-group" key={group.name}><legend>{group.name}</legend><p>{group.description}</p><div className="admin-two">{group.fields.map(([key, label, min, max, step]) => <Field key={key} label={label}><input type="number" required min={min} max={max} step={step === 1 ? 1 : 'any'} value={draft.parameters[key]} onChange={e => changeParameter(key, e.target.value === '' ? '' : Number(e.target.value))}/><small>Default: {DEFAULT_PARAMETERS[key]}</small></Field>)}</div><button className="admin-button" type="button" onClick={() => { const parameters = { ...draft.parameters }; for (const [key] of group.fields)
                parameters[key] = DEFAULT_PARAMETERS[key]; setDraft({ ...draft, parameters, dirty: true }); setPreview(null); }}>Reset {group.name}</button></fieldset>)}</div>
     <p>Uptrend when the EMA is above the Bollinger middle line and the MACD line is above 0. Downtrend when both are below. Anything else is No confirmed trend. Only completed candles count.</p>
     <div className="admin-toolbar"><button className="admin-button primary" disabled={busy}>Save draft</button><button type="button" className="admin-button" onClick={() => setDraft(null)}>Close editor</button></div>
     {draft.id && !draft.dirty && <div className="admin-preview"><h3>Preview on completed candles</h3><p>This compares up to 1,000 completed candles with the current settings. It counts trend changes; it does not calculate trading returns.</p><div className="admin-toolbar"><select aria-label="Preview market" value={previewMarket} onChange={e => { setPreviewMarket(e.target.value); setPreview(null); }}>{data.markets.filter(m => m.status !== 'archived').map(m => <option key={m.symbol}>{m.symbol}</option>)}</select><select aria-label="Preview timeframe" value={previewFrame} onChange={e => { setPreviewFrame(e.target.value as Timeframe); setPreview(null); }}>{frames.map(tf => <option key={tf}>{tf}</option>)}</select><button className="admin-button" type="button" disabled={busy} onClick={() => void run({ action: 'strategy.preview', id: draft.id, revision: draft.revision, symbol: previewMarket, interval: previewFrame }, (r, next) => { setPreview(r.preview); setDraft(next.strategies.find(s => s.id === draft.id) ?? draft); })}>Run preview</button></div>{preview && <><p>{preview.candles} candles · {date(preview.from)} to {date(preview.to)}</p><div className="admin-two"><article><h3>Live settings</h3><p>{preview.liveState}</p><p>{preview.liveChanges} recorded changes</p></article><article><h3>This draft</h3><p>{preview.state}</p><p>{preview.changes} recorded changes</p></article></div></>}
      <button type="button" className="admin-button primary" disabled={!owner || busy || draft.preview_revision !== draft.revision} onClick={() => setConfirm(draft)}>Review and apply</button></div>}
    </form>}
    <h2>Saved versions</h2><div className="admin-table-wrap"><table><thead><tr><th>Version</th><th>State</th><th>Created</th><th>Change note</th><th>Actions</th></tr></thead><tbody>{data.strategies.map(s => <tr key={s.id}><td><strong>{s.name}</strong><small>{s.id}</small></td><td><Badge>{s.id === data.state!.live_version ? 'live' : s.status}</Badge></td><td>{date(s.created_at)}</td><td>{s.note || 'Original published setup'}</td><td><div className="admin-actions">{s.status === 'draft' ? <button className="admin-button" disabled={busy} onClick={() => { setDraft({ ...s, parameters: { ...s.parameters } }); setPreview(null); }}>Edit draft</button> : <><button className="admin-button" onClick={() => openDraft(s)}>Copy to draft</button><button className="admin-button" disabled={!owner || busy || s.id === data.state!.live_version} onClick={() => setConfirm(s)}>Restore</button></>}</div></td></tr>)}</tbody></table></div>
   </>}
   {tab === 'Signals' && <><form className="admin-toolbar" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try {
        await refresh(page, filters);
    }
    catch (e) {
        setError((e as Error).message);
    }
    finally {
        setBusy(false);
    } }}><select aria-label="Filter signal market" value={filters.symbol} onChange={e => setFilters({ ...filters, symbol: e.target.value })}><option value="">All projects</option>{data.markets.map(m => <option key={m.symbol}>{m.symbol}</option>)}</select><select aria-label="Filter signal timeframe" value={filters.interval} onChange={e => setFilters({ ...filters, interval: e.target.value })}><option value="">All timeframes</option>{frames.map(t => <option key={t}>{t}</option>)}</select><input aria-label="Filter version" placeholder="Version ID (optional)" value={filters.version} onChange={e => setFilters({ ...filters, version: e.target.value })}/><button className="admin-button" disabled={busy}>Filter</button></form><div className="admin-table-wrap"><table><thead><tr><th>Confirmed</th><th>Market</th><th>Trend</th><th>Reference price</th><th>Source</th><th>Version</th></tr></thead><tbody>{data.events.map(e => <tr key={e.id}><td>{date(e.confirmedAt)}</td><td>{e.symbol}<small>{e.interval}</small></td><td>{e.state}</td><td>{e.price} USDT</td><td>{e.source}</td><td><code>{e.version}</code></td></tr>)}</tbody></table>{!data.events.length && <Empty>No confirmed changes match these filters.</Empty>}</div><p className="admin-footnote">Latest 100 matching events. Recovered events come from historical candles. These are signal records, not executed trades.</p></>}
   {tab === 'Health' && <><article className="admin-card"><h2>Recording status</h2><p>Market requests update shared records while Sentinel is in use. There is currently no scheduled background recorder. Historical candles fill gaps when a market is requested again.</p><p>A recent successful check means the server reached the feed. It does not guarantee every market is being monitored continuously.</p></article><div className="admin-table-wrap"><table><thead><tr><th>Market</th><th>Status</th><th>Last check</th><th>Last success</th><th>Details</th></tr></thead><tbody>{data.health.map(h => <tr key={h.symbol + h.interval}><td>{h.symbol}<small>{h.interval}</small></td><td><Badge>{data.generatedAt - h.checked_at > 120000 ? 'Stale' : h.status === 'healthy' ? 'Healthy' : 'Error'}</Badge></td><td>{date(h.checked_at)}</td><td>{date(h.success_at)}</td><td>{h.message ?? 'Feed available'}</td></tr>)}</tbody></table>{!data.health.length && <Empty>No feed checks have been recorded yet. Open an available market to start.</Empty>}</div></>}
   {tab === 'Activity' && <div className="admin-table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>{data.audits.map(a => <tr key={a.id}><td>{date(a.created_at)}</td><td>{a.actor_email}</td><td>{a.action}</td><td><code>{a.target}</code></td><td><button className="admin-button" onClick={() => setAuditRow(a)}>View change</button></td></tr>)}</tbody></table>{!data.audits.length && <Empty>Administrative changes will appear here.</Empty>}<p className="admin-footnote">Latest 100 changes. Previous audit records remain stored.</p></div>}
   <footer className="admin-footer">Sentinel administration <span>Last loaded {date(data.generatedAt)}</span></footer>
  </section></div>
  <Dialog open={!!editor} onClose={() => { if (!busy)
        setEditor(null); }} title={editor ? `${editor.value.revision ? 'Edit' : 'Add'} ${editor.kind === 'market' ? 'project' : editor.kind === 'user' ? 'account' : 'plan'}` : ''} className="admin-dialog">
   {editor && <form onSubmit={saveEditor} className="admin-form">{error && <p className="admin-error" role="alert">{error}</p>}
    {editor.kind === 'market' && <><Field label="Exchange symbol"><input required maxLength={30} placeholder="BTCUSDT" disabled={!!editor.value.revision} value={editor.value.symbol} onChange={e => setEditor({ ...editor, value: { ...editor.value, symbol: e.target.value.toUpperCase() } })}/></Field><Field label="Project name"><input required maxLength={80} value={editor.value.name} onChange={e => setEditor({ ...editor, value: { ...editor.value, name: e.target.value } })}/></Field><div className="admin-two"><Field label="Category"><input required maxLength={40} value={editor.value.category} onChange={e => setEditor({ ...editor, value: { ...editor.value, category: e.target.value } })}/></Field><Field label="Display order"><input type="number" min="0" max="10000" required value={editor.value.sortOrder} onChange={e => setEditor({ ...editor, value: { ...editor.value, sortOrder: Number(e.target.value) } })}/></Field></div><Field label="Status"><select value={editor.value.status} onChange={e => setEditor({ ...editor, value: { ...editor.value, status: e.target.value } })}>{['active', 'paused', 'hidden', 'archived'].map(s => <option key={s}>{s}</option>)}</select></Field><FramePicker value={editor.value.timeframes} onChange={v => setEditor({ ...editor, value: { ...editor.value, timeframes: v } })}/><p>Archive removes this project from the dashboard and preserves its signal history. New projects are checked against the exchange before saving.</p></>}
    {editor.kind === 'user' && <><Field label="Email"><input type="email" required maxLength={254} disabled={!!editor.value.id} value={editor.value.email} onChange={e => setEditor({ ...editor, value: { ...editor.value, email: e.target.value } })}/></Field><Field label="Name"><input required maxLength={100} value={editor.value.name} onChange={e => setEditor({ ...editor, value: { ...editor.value, name: e.target.value } })}/></Field><div className="admin-two"><Field label="Role"><select disabled={!owner || editor.value.role === 'owner'} value={editor.value.role} onChange={e => setEditor({ ...editor, value: { ...editor.value, role: e.target.value } })}>{(editor.value.role === 'owner' ? ['owner'] : ['user', 'support', 'admin']).map(r => <option key={r}>{r}</option>)}</select></Field><Field label="Account status"><select disabled={editor.value.role === 'owner'} value={editor.value.status} onChange={e => setEditor({ ...editor, value: { ...editor.value, status: e.target.value } })}><option>active</option><option>suspended</option></select></Field></div><Field label="Complimentary access"><select value={editor.value.grantPlan} onChange={e => setEditor({ ...editor, value: { ...editor.value, grantPlan: e.target.value } })}><option value="">None</option>{data.plans.map(p => <option key={p.id}>{p.id}</option>)}</select></Field>{editor.value.grantPlan && <><Field label="Access expires (your local time)"><input type="datetime-local" required value={editor.value.grantDate} onChange={e => setEditor({ ...editor, value: { ...editor.value, grantDate: e.target.value } })}/></Field><Field label="Reason for complimentary access"><textarea required maxLength={300} value={editor.value.grantReason} onChange={e => setEditor({ ...editor, value: { ...editor.value, grantReason: e.target.value } })}/></Field><p>An unexpired grant temporarily overrides the paid plan. Billing continues unchanged.</p></>}<p>Suspension blocks Sentinel access. It does not cancel billing. Added accounts must sign in with the specified email; no invitation is sent.</p></>}
    {editor.kind === 'plan' && <><Field label="Monthly price (USD)"><input required type="number" min="0" max="10000" step="0.01" value={editor.value.priceCents / 100} onChange={e => setEditor({ ...editor, value: { ...editor.value, priceCents: Math.round(Number(e.target.value) * 100) } })}/></Field><Field label="Market limit (leave empty for all)"><input type="number" min="1" max="500" value={editor.value.marketLimit ?? ''} onChange={e => setEditor({ ...editor, value: { ...editor.value, marketLimit: e.target.value === '' ? null : Number(e.target.value) } })}/></Field><FramePicker value={editor.value.timeframes} onChange={v => setEditor({ ...editor, value: { ...editor.value, timeframes: v } })}/>{['social', 'enabled'].map(k => <label className="admin-check" key={k}><input type="checkbox" checked={editor.value[k]} onChange={e => setEditor({ ...editor, value: { ...editor.value, [k]: e.target.checked } })}/>{k === 'social' ? 'Include Social Pulse' : 'Open to new subscriptions'}</label>)}<Field label="Stripe monthly USD price ID"><input placeholder="price_…" value={editor.value.stripePriceId ?? ''} onChange={e => setEditor({ ...editor, value: { ...editor.value, stripePriceId: e.target.value } })}/></Field><p>Access changes affect existing members. Checkout verifies the linked price before starting a payment.</p></>}
    <div className="admin-toolbar"><button className="admin-button primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button><button type="button" className="admin-button" disabled={busy} onClick={() => setEditor(null)}>Cancel</button></div>
   </form>}
  </Dialog>
  <Dialog open={!!confirm} onClose={() => { if (!busy)
        setConfirm(null); }} title="Apply signal settings" className="admin-dialog">{confirm && <div className="admin-form">{error && <p className="admin-error" role="alert">{error}</p>}<p><strong>{confirm.name}</strong> will become the shared setup for every market and subscriber.</p><p>Earlier readings keep their original version. New performance references begin on completed candles after this change is applied.</p><p>This creates a new version, including when restoring an old setup.</p><div className="admin-toolbar"><button className="admin-button primary" disabled={busy} onClick={() => void run({ action: 'strategy.publish', id: confirm.id, revision: confirm.revision, liveRevision: data.state!.revision }, () => { setConfirm(null); setDraft(null); setPreview(null); })}>{busy ? 'Applying…' : 'Apply for everyone'}</button><button className="admin-button" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button></div></div>}</Dialog>
  <Dialog open={!!auditRow} onClose={() => setAuditRow(null)} title="Recorded change" className="admin-dialog">{auditRow && <><p>{auditRow.action} · {date(auditRow.created_at)}</p><h3>Before</h3><pre>{JSON.stringify(JSON.parse(auditRow.before_json || 'null'), null, 2)}</pre><h3>After</h3><pre>{JSON.stringify(JSON.parse(auditRow.after_json || 'null'), null, 2)}</pre></>}</Dialog>
 </main>;
}

/** Dashboard banner: one short message for every visitor, e.g. new features or maintenance. */
function AnnouncementCard({ value, editable, busy, onSave }: { value: { message: string; tone: 'info' | 'warning' } | null; editable: boolean; busy: boolean; onSave: (message: string, tone: string) => void }) {
    const [message, setMessage] = useState(value?.message ?? ''), [tone, setTone] = useState<string>(value?.tone ?? 'info');
    return <article className="admin-card admin-announcement"><h2>Dashboard announcement</h2>
        <p>{value ? 'Showing on the dashboard for every visitor.' : 'No announcement is showing.'}</p>
        <label>Message<textarea value={message} maxLength={280} rows={2} disabled={!editable} placeholder="New: 3-minute and 3-day timeframes." onChange={e => setMessage(e.target.value)} /></label>
        <label>Style<select value={tone} disabled={!editable} onChange={e => setTone(e.target.value)}><option value="info">Information</option><option value="warning">Warning</option></select></label>
        <div className="admin-actions"><button className="admin-button primary" disabled={!editable || busy || !message.trim()} onClick={() => onSave(message, tone)}>Publish</button>{value && <button className="admin-button" disabled={!editable || busy} onClick={() => { setMessage(''); onSave('', tone); }}>Remove</button>}<small>{message.length}/280</small></div>
    </article>;
}
