// TEST ONLY. Preloaded with `node --import` by the HTTP smoke test so the built
// app can run without reaching the real futures feed. It intercepts requests to
// the private adapter origin and answers with clearly synthetic, deterministic
// candles. It is never imported by application code.
import { futuresBody, futureContract } from '../futures-fixtures.mjs';

const ORIGIN = 'https://api.mexc.com';
const NATIVE = { Min1: 60000, Min5: 300000, Min15: 900000, Min30: 1800000, Min60: 3600000, Hour4: 14400000, Hour8: 28800000, Day1: 86400000 };
const realFetch = globalThis.fetch;
globalThis.__syntheticFeedCalls = 0;

function price(time, duration) {
  const i = time / duration;
  // Slow swings with alternating drift so the engine sees up, quiet and down phases.
  return 1000 + 120 * Math.sin(i / 37) + 45 * Math.sin(i / 9) + 8 * Math.sin(i / 2.3);
}

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin !== ORIGIN) return realFetch(input, init);
  globalThis.__syntheticFeedCalls++;
  if (process.env.SYNTHETIC_FEED_DOWN === '1') return new Response('unavailable', { status: 503 });
  if (url.pathname.endsWith('/contract/detail/country')) return Response.json({ success: true, code: 0, data: futureContract(url.searchParams.get('symbol')) });
  const duration = NATIVE[url.searchParams.get('interval')];
  if (!duration || !url.pathname.startsWith('/api/v1/contract/kline/')) return Response.json({ success: false, code: 400 }, { status: 400 });
  const start = Number(url.searchParams.get('start')) * 1000;
  const end = Math.min(Number(url.searchParams.get('end')) * 1000, Date.now());
  const rows = [];
  for (let t = Math.ceil(start / duration) * duration; t <= end && rows.length < 2000; t += duration) {
    const open = price(t, duration), close = price(t + duration, duration);
    rows.push([t, open.toFixed(4), (Math.max(open, close) + 2).toFixed(4), (Math.min(open, close) - 2).toFixed(4), close.toFixed(4), '10', t + duration]);
  }
  return Response.json(futuresBody(rows));
};
