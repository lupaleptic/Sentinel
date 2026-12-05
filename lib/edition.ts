// Which build this is. Both values are inlined at build time.
//
// "server" (default): the full app on Node, with accounts, admin, billing and
// shared history (`npm run build`).
// "static": a browser-only web preview for static hosting such as GitHub Pages
// (`npm run build:pages`). No server: market data and readings are worked out
// in each visitor's browser, and accounts, plans and admin are not included.
export const STATIC_EDITION = process.env.NEXT_PUBLIC_SENTINEL_EDITION === 'static';

/** URL prefix when the site is served from a sub-path, e.g. "/Sentinel" on GitHub Pages. */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

/** Prefix a file from public/ (raw <img>, canvas and fetch URLs are not rewritten by Next). */
export const asset = (path: string) => `${BASE_PATH}${path}`;
