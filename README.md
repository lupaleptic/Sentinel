# Sentinel

Futures trend monitor: a portable rebuild of the published **v182** release. It shows what the last completed candle confirms (Uptrend, Downtrend or No confirmed trend), why, and how far price has moved since that confirmation.

## The trend rule

| Check | Uptrend | Downtrend |
|---|---|---|
| EMA 5 vs Bollinger middle line (SMA 20 of close) | above | below |
| MACD line (EMA 5 − EMA 24 of close) vs 0 | above | below |

Both checks must agree; anything else (including touching the line) is **No confirmed trend**. Only completed candles decide, with 80 candles of warm-up. The settings live in `lib/strategy-config.ts` (version `sentinel-2026-12-ema-bb-macd-v1`) and can be drafted, previewed and published in Admin → Indicators.

**Momentum** (under Direction) is a scale from −1 to +1 built from the smaller timeframes' confirmed states (+1 up, 0 none, −1 down), nearest smaller timeframe weighted most (1, ½, ⅓ …). It reads *Building* when they agree with the selected trend, *Easing* when they turn against it, *Mixed* otherwise (*Leaning up/down* when there is no confirmed trend). See `lib/momentum.ts`. It keeps a shared, versioned record of direction changes. It is a monitoring product only: no order execution, no trading alerts, no return guarantees.

Same product, new home, with a simpler trend rule (above) replacing the v182 multi-indicator engine. Storage logic, access rules, admin control room, dashboard, share cards and styling are carried over from the v182 source. The hosting layer was replaced:

| v182 (original host) | This rebuild |
|---|---|
| Vinext + Vite on Cloudflare Workers | Standard **Next.js 16** on **Node 24** (`next build` / `next start`) |
| Cloudflare D1 binding `DB` | Built-in **node:sqlite** behind the same D1-style API (`db/binding.ts`) |
| Hosted ChatGPT identity headers | Own signed-session boundary: **OIDC** (any standard provider) plus a loopback-only dev sign-in |
| Hard-coded site origin / owner mailbox | `SENTINEL_ORIGIN`, `SENTINEL_OWNER_EMAIL` env vars |

## Quick start (local, no accounts needed)

```bash
cd sentinel
npm install
cp .env.example .env.local      # then set SENTINEL_OWNER_EMAIL to the email you'll sign in with
npm run db:init                 # creates .data/sentinel.sqlite from sql/fresh-install.sql (once)
npm run build
npm start                       # http://127.0.0.1:8787
```

* Guests get the read-only preview: first active market (BTC), 1h only.
* With `SENTINEL_DEV_LOGIN=1` (the default in `.env.example`), `/login` shows a **local development sign-in**. Sign in with your `SENTINEL_OWNER_EMAIL` to become owner and open `/admin`. Any other email gets the 7-day Starter trial. The form appears only when both the configured origin and the request are loopback.
* `npm run dev` runs the hot-reloading dev server on the same port.

Live market panels need the server to reach the futures feed. If the feed is unreachable, the app shows delayed/unavailable states and does not invent prices.

## Web preview (GitHub Pages)

A browser-only edition for static hosting, published at https://lupaleptic.github.io/Sentinel/.

```bash
npm run build:pages     # writes out/ for the /Sentinel path; BASE_PATH= npm run build:pages for a domain root
```

* Same dashboard, trend rule, momentum, chart and share card. All 28 markets and every timeframe are open.
* No server: each visitor's browser reads public futures candles from an exchange that allows browser access (`lib/gate-feed.ts`; the server's feed does not allow it) and runs the same validation and trend engine. Readings are rebuilt from completed candles and labelled recovered; history is not shared between visitors.
* Not included: sign-in, plans and billing, admin, shared history and Social Pulse.
* `.github/workflows/pages.yml` rebuilds and publishes it on every push to `main`. One-time setup: repository **Settings → Pages → Source: GitHub Actions**.
* How it is wired: `NEXT_PUBLIC_SENTINEL_EDITION=static` (`lib/edition.ts`) switches the data calls, and the static build only picks up `*.static.tsx` route files (`app/page.static.tsx`, `app/layout.static.tsx`), so the server routes stay out.

## Checks

```bash
npm test            # logic tests (engine vs an independent reference of the rule, momentum, storage, access…) + HTTP smoke tests against the built app (run `npm run build` first)
npm run db:verify   # 14 tables, 28 markets in order (incl. SAGA, THE, RIVER), 3 plans, live sentinel-2026-12-ema-bb-macd-v1
npm run typecheck
npm run lint        # no errors or warnings
```

The smoke test (`tests/http-smoke.test.mjs`) starts `next start` on a throwaway database. A test-only preload (`tests/support/synthetic-feed.mjs`) gives it synthetic candles, so it needs no network. It covers: pages render; no provider names leak; guest/locked/3m gates; wrong feed token or version; reproducible shared trend IDs; forged identity headers and tampered cookies ignored; owner bootstrap; staff access; admin page; same-origin mutation guard; Starter 5-vs-6 market limit; and billing disconnected.

## Going live

See **LAUNCH.md** for the step-by-step: Fly.io (`Dockerfile`, `fly.toml`), Auth0 sign-in and Stripe billing.

## Environment variables

See `.env.example`. Summary:

| Variable | Needed | Purpose |
|---|---|---|
| `SENTINEL_ORIGIN` | always | Public origin. Used for mutation Origin checks, the OIDC redirect (`<origin>/auth/callback`) and billing returns. |
| `NEXT_PUBLIC_SENTINEL_SHARE_URL` | build time | Link placed in share text. |
| `SENTINEL_OWNER_EMAIL` | yes | Verified email that becomes owner on first sign-in (once, audited). |
| `SENTINEL_SESSION_SECRET` | non-local origins | 32+ chars. Locally, one is generated in `.data/session-secret`. |
| `SENTINEL_DB_PATH` | optional | SQLite file (default `.data/sentinel.sqlite`). |
| `SENTINEL_DEV_LOGIN` | local only | `1` enables loopback dev sign-in. Ignored on any non-loopback origin. |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (`OIDC_SCOPE`) | for real sign-in | Any OpenID Connect provider. Requires `email_verified`. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | optional | Billing. Disconnected until set. Use test mode first. |
| `LUNARCRUSH_API_KEY` | optional | Social Pulse. Shows unavailable until set. |

## Integrations that need your accounts

1. **Identity provider (required before public launch).** Register an OIDC app. Set the redirect URI to `https://<your-origin>/auth/callback` and the scopes to `openid email profile`, then set the three `OIDC_*` vars. Subjects are stored as `oidc:<issuer-host>:<sub>`.
2. **Stripe (optional).** Create test-mode monthly USD prices for Starter $10, Plus $49 and Pro $79, then map each in Admin → Plans. Register the `POST /api/billing/webhook` endpoint for `customer.subscription.created/updated/deleted` and `invoice.paid`.
3. **Social data (optional).** A licensed API key, set as `LUNARCRUSH_API_KEY`.
4. **Hosting.** Any Node 24 host with a persistent disk for the SQLite file (a VM, Fly.io, Railway, Render with a disk, etc.). Run `npm ci && npm run build && npm start` behind HTTPS, and set `SENTINEL_ORIGIN` to the HTTPS origin. Static-only hosting can't run the API.

## Project layout

```
app/            pages (/, /login, /account, /admin), API routes, /auth/* sign-in routes, identity.ts
components/     dashboard, admin panel, settings/training/about/help, share dialog (from v182)
db/             storage + access logic (from v182); binding.ts = SQLite D1 adapter (new)
lib/            trend engine, strategy config, recovery, feed adapter, access policy; session.ts + oidc.ts (new)
hooks/          market feed, confirmed trend, sweeps, social, viewport fit (from v182)
public/ assets/ fonts, logos, project tiles, share templates (from v182)
sql/            fresh-install.sql (schema + default config)
drizzle/        the six original migrations (used by tests)
tests/          logic tests and the http-smoke test
SPEC.md         product spec: rule, momentum, recording, screens, access
```

Read `SPEC.md` for the full product spec.
