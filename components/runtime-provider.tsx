"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { RuntimeCatalog } from '../lib/admin-types';
import type { Timeframe } from '../lib/config';
import { resetDeniedTrends } from '../lib/trend-client';
import { STATIC_EDITION } from '../lib/edition';
const Context = createContext<RuntimeCatalog | null>(null);
export function RuntimeProvider({ initial, children }: {
    initial: RuntimeCatalog;
    children: ReactNode;
}) {
    const [catalog, setCatalog] = useState(initial);
    useEffect(() => {
        // The static web preview's catalog is fixed at build time.
        if (STATIC_EDITION) return;
        let stopped = false, busy = false;
        const refresh = async () => { if (busy) return; busy = true; try {
            const r = await fetch('/api/runtime', { cache: 'no-store' });
            if (r.ok) {
                const next = await r.json() as RuntimeCatalog;
                if (!stopped)
                    setCatalog(previous => { if (JSON.stringify(previous.access) !== JSON.stringify(next.access) || JSON.stringify(previous.markets) !== JSON.stringify(next.markets) || previous.strategy.version !== next.strategy.version) resetDeniedTrends(); return next; });
            }
        }
        catch { } finally { busy = false; } };
        const timer = setInterval(refresh, 30000);
        window.addEventListener('focus', refresh);
        window.addEventListener('sentinel-access-refresh', refresh);
        return () => { stopped = true; clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('sentinel-access-refresh', refresh); };
    }, []);
    return <Context.Provider value={catalog}>{children}</Context.Provider>;
}
export function useRuntime() { const value = useContext(Context); if (!value)
    throw new Error('Sentinel settings are unavailable.'); return value; }
export function marketAllowed(catalog: RuntimeCatalog, symbol: string, interval?: Timeframe) {
    const { access } = catalog;
    const active = catalog.markets.filter(m => m.status === 'active');
    const index = active.findIndex(m => m.symbol === symbol);
    return index >= 0 && index < access.marketLimit && (!access.expiresAt || access.expiresAt > Date.now()) && (!interval || (access.timeframes.includes(interval) && active[index].timeframes.includes(interval)));
}
