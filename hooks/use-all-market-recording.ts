"use client";
import { useEffect, useEffectEvent } from 'react';
import {useRuntime,marketAllowed} from '../components/runtime-provider';
import { requestTrend } from '../lib/trend-client';

// Warm shared server-verified history. Browsers never submit reference prices.
export function useAllMarketRecording() {
  const catalog=useRuntime();
  const jobs=catalog.markets.flatMap(m=>m.timeframes.filter(tf=>marketAllowed(catalog,m.symbol,tf)).map(interval=>({symbol:m.symbol,interval})));
  const signature=JSON.stringify(jobs)+catalog.strategy.version;
  // Restart only when the job list or strategy version changes (signature);
  // each sweep reads the latest values.
  const latest = useEffectEvent(() => ({ jobs, strategy: catalog.strategy }));
  useEffect(() => {
    let stopped = false, running = false;
    async function sweep() {
      if (stopped || running) return;
      running = true;
      const { jobs, strategy } = latest();
      let index = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (!stopped && index < jobs.length) {
          const { symbol, interval } = jobs[index++];
          await requestTrend(symbol, interval, false, strategy).catch(() => {});
        }
      }));
      running = false;
    }
    void sweep();
    const timer = setInterval(() => { void sweep(); }, 15000);
    return () => { stopped = true; clearInterval(timer); };
  }, [signature]);
}
