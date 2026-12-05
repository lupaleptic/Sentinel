# Sentinel: product spec

Use this file to rebuild Sentinel from scratch, or to understand the code in this folder. The code here is a working reference implementation.

## What it is

Sentinel is a futures-market trend monitor for USDT perpetual futures. For each market and timeframe it shows one of three states: **Uptrend**, **Downtrend** or **No confirmed trend**. It also shows why, and how far price has moved since the state was confirmed. Sentinel is for monitoring only. It never places orders or sends trading alerts, and it promises no returns.

## The trend rule (the whole strategy)

All indicators are calculated on the **close** price of **completed candles only**.

| Indicator | Definition |
|---|---|
| EMA | EMA(5) of close. Seeded with the first close, alpha = 2/(n+1) |
| BB middle line | SMA(20) of close (the Bollinger Bands basis; the StdDev is not used) |
| MACD line | EMA(5) − EMA(24) of close (the signal line is not used) |

- **Uptrend:** EMA > BB middle **and** MACD line > 0
- **Downtrend:** EMA < BB middle **and** MACD line < 0
- **No confirmed trend:** anything else, including exact equality
- **Warm-up:** 80 completed candles before any reading counts.
- **Version id:** `sentinel-2026-12-ema-bb-macd-v1`. Change the version whenever the rule changes. Recorded history is kept per version.
- **Admin settings:** the owner can edit all five lengths: emaLength 5, bbLength 20, macdFast 5, macdSlow 24, warmup 80. Edits go through draft → preview on 1,000 candles → publish. Every published version is immutable.

## Momentum scale

Momentum shows how the **smaller** timeframes line up with the selected one. It is a continuous scale, not dots.

- **Score:** each smaller timeframe gives +1 for Uptrend, 0 for No confirmed trend and −1 for Downtrend. Weights are 1, ½, ⅓, … with the nearest smaller timeframe weighted most. The score is the weighted mean, from −1 to +1.
- **Labels when there is a trend:**
  - *Building* when the score agrees with the trend by more than ⅓.
  - *Easing* when it opposes the trend by more than ⅓.
  - *Mixed* otherwise.
- **Labels with no confirmed trend:** *Leaning up*, *Leaning down* or *Mixed*.
- **3m:** shows "No smaller timeframe".
- **Locked or missing timeframes:** they are skipped. If none are left, the scale shows "Unavailable".
- **Display:** a red → blue → green track with a marker.

## Recording and performance

- **Events:** a change of state on a completed candle is recorded as an event. Its id is `version:symbol:interval:confirmedAt`, where `confirmedAt = candle close + 1 ms`. The event stores the close price. Events are shared by all users and are reproducible.
- **Performance period:** a confirmed Uptrend or Downtrend starts one. It ends at the next state change; returning to No confirmed trend also ends it. Every new trend starts afresh. While no period is active, the UI shows UNMEASURED.
- **Live candle:** the open candle can show an early **preview** state. A preview never ends a period or writes a record.
- **Recovery:** missed changes are rebuilt from completed candles and labelled as recovered. Never invent a start that lies before the available history.
- **3m and 3d candles:** built from three consecutive 1m or 1d candles, aligned to UTC (Unix epoch). 8h is read directly.

## Screens

- **Market overview:**
  - Market list with search.
  - Timeframe buttons, largest first: 3d · 1d · 8h · 4h · 1h | 30m · 15m · 5m · 3m. Each has a coloured dot for its own state.
  - Price, Direction, Momentum scale, Price performance (percentage, timer, history, share card).
  - MACD-line chart with a date axis, a hover/keyboard cursor and markers where the state changed. The line is coloured by state: red, blue or green.
- **Signal intelligence:**
  - Card "EMA 5 vs BB middle": the distance in % and whether the EMA is above or below.
  - Card "MACD line": the value and whether it is above or below 0.
  - Card "Candle status": Live or Closed, with the close time.
  - "Why this state" lists both checks and the result.
- **Other pages:** Settings (membership), Training, About, Help, Social Pulse (Pro only, needs a licensed social data API), risk and data notice.
- **/login, /account, /admin:**
  - Admin tabs: Overview, Projects (markets), Users, Plans, Indicators, Signals, Health, Activity.
  - Roles: owner, staff and support.

## Access

| Plan | Price | Markets | Timeframes | Social |
|---|---|---|---|---|
| Guest | — | first market (BTC) | 1h | no |
| Starter (7-day trial on first sign-in) | $10/mo | 5 | 3d 1d 8h 4h 1h | no |
| Plus | $49/mo | 20 | all | no |
| Pro | $79/mo | all 27 | all | yes |

- **Markets:** 27 USDT perpetuals, listed in `lib/config.ts`.
- **Owner:** the verified email in `SENTINEL_OWNER_EMAIL` becomes owner on first sign-in.
- **Billing:** Stripe, optional.

## Tech used here

- **Stack:** Next.js 16 and React 19 on Node 24.
- **Database:** node:sqlite (`DatabaseSync`) behind a D1-style API in `db/binding.ts`. A new database is initialised from `sql/fresh-install.sql`.
- **Sign-in:**
  - An HMAC-signed session cookie.
  - OIDC sign-in with PKCE, which requires a verified email.
  - A loopback-only dev sign-in (`SENTINEL_DEV_LOGIN=1`).
  - Request headers are never trusted as identity.
- **Market data:** a server-side adapter for the futures feed in `lib/mexc-feed.ts`. Never show provider names in the UI. If data is unavailable, show it as delayed or unavailable; never invent prices.

### Key files

| File | Contents |
|---|---|
| `lib/strategy-config.ts`, `lib/trend-engine.ts` | the rule and the incremental engine |
| `lib/momentum.ts`, `components/momentum-scale.tsx` | momentum scale |
| `lib/chart-timeline.ts`, `components/dashboard.tsx` | chart and dashboard |
| `db/trends.ts`, `lib/trend-recovery.ts`, `lib/performance-periods.ts` | recording, recovery and periods |
| `lib/access-policy.ts`, `db/accounts.ts` | plans and roles |
| `tests/` | `npm test`: the engine checked against a separate reference version of the rule, plus momentum, storage, access and an HTTP smoke test |
