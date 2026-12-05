"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  TF_LABEL,
  type Timeframe,
  type MembershipTier,
} from "../lib/config";
import {
  direction,
  type Snapshot,
  type IndicatorState,
} from "../lib/signals";
import type { StrategyParameters } from "../lib/strategy-config";
import type { Transition } from "../lib/market-data";
import { bandLayout, liveMomentum, momentumGradient, momentumWord } from "../lib/momentum-bands";
import type { Candle } from "../lib/market-data";
import { useMarketFeed } from "../hooks/use-market-feed";
import { useAllMarketRecording } from "../hooks/use-all-market-recording";
import { useDashboardFit } from "../hooks/use-dashboard-fit";
import { useSocialFeed } from "../hooks/use-social-feed";
import { Brand, Dialog, Icon } from "./primitives";
import { RiskNotice } from "./risk-notice";
import { SocialPulse } from "./social-pulse";
import { LiveMovement } from "./live-movement";
import { TrendHistory } from "./trend-history";
import { MomentumScale } from "./momentum-scale";
import { TimeframeButtons } from "./timeframe-buttons";
import { WorkspaceTabs, WORKSPACE_TABS, workspaceTabFromHash, type WorkspaceTab } from "./workspace-tabs";
import { SettingsPage } from "./settings-page";
import { TrainingPage, AboutPage, HelpPage } from "./workspace-pages";

import {useRuntime,marketAllowed} from './runtime-provider';
import { marketTicker } from '../lib/market-source';
import { asset, STATIC_EDITION } from '../lib/edition';

function priceText(value: number) {
  const digits =
    value >= 1
      ? 2
      : Math.min(10, Math.max(4, Math.ceil(-Math.log10(value)) + 3));
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: value < 1 ? digits : 2,
    maximumFractionDigits: digits,
  }).format(value);
}
function signedPercent(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(2)}%`;
}
function compactNumber(value: number) {
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 1 : abs >= 1 ? 3 : Math.min(10, Math.max(4, Math.ceil(-Math.log10(abs || 1)) + 3));
  return `${value > 0 ? "+" : ""}${new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value)}`;
}
/** The two checks of the trend rule, read from the last completed candle. */
function conditions(s: Snapshot, p: StrategyParameters) {
  const ema = direction(s.emaValue - s.basisValue);
  const macd = direction(s.macdValue);
  return [
    {
      label: `EMA ${p.emaLength} vs BB middle`,
      detail: `EMA ${p.emaLength} vs SMA ${p.bbLength}`,
      display: signedPercent(((s.emaValue - s.basisValue) / s.basisValue) * 100),
      tone: ema,
      text: ema === "positive" ? "Above" : ema === "negative" ? "Below" : "Equal",
    },
    {
      label: "MACD line",
      detail: `EMA ${p.macdFast} − EMA ${p.macdSlow}`,
      display: compactNumber(s.macdValue),
      tone: macd,
      text: macd === "positive" ? "Above 0" : macd === "negative" ? "Below 0" : "At 0",
    },
  ];
}
function ruleResult(rows: ReturnType<typeof conditions>) {
  const [ema, macd] = rows;
  if (ema.tone === "positive" && macd.tone === "positive") return "Both point up: Uptrend.";
  if (ema.tone === "negative" && macd.tone === "negative") return "Both point down: Downtrend.";
  return "The two checks disagree: No confirmed trend.";
}

function MarketLogo({ ticker }: { ticker: string }) {
  const [failed,setFailed]=useState(false);
  return (
    <span className="market-logo-tile" data-ticker={ticker} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static tile with an onError fallback */}
      {failed ? <span>{ticker.slice(0,2)}</span> : <img
        onError={()=>setFailed(true)} src={asset(`/project-logos/${ticker.toLowerCase()}.png`)}
        alt=""
        width="32"
        height="32"
      />}
    </span>
  );
}

function MarketList({
  symbol,
  onPick,
  onLocked,
}: {
  symbol: string;
  onPick: (symbol: string) => void;
  onLocked: () => void;
}) {
  const catalog=useRuntime(), PAIRS=catalog.markets;
  const [query, setQuery] = useState("");
  const selected = PAIRS.find((pair) => pair.symbol === symbol);
  const searching = Boolean(query.trim());
  const list = useMemo(
    () =>
      PAIRS.filter(
        (p) =>
          (query.trim() || p.symbol !== symbol) &&
          `${p.name} ${p.symbol} ${marketTicker(p.symbol)}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [query, symbol, PAIRS],
  );
  return (
    <div className="market-list-content">
      <label className="search-box">
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search markets"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button onClick={() => setQuery("")} aria-label="Clear market search">
            <Icon name="close" />
          </button>
        )}
      </label>
      {selected && !searching && (
        <div className="selected-market-block">
          <span className="market-section-label">Selected market</span>
          <button
            className="selected-market-chip"
            aria-label={`${selected.name} ${marketTicker(selected.symbol)} / USDT, selected market`}
            aria-pressed="true"
            onClick={() => {
              if (!marketAllowed(catalog,selected.symbol))
                onLocked();
              else onPick(selected.symbol);
            }}
          >
            <MarketLogo ticker={selected.ticker} />
            <span>{selected.name}</span>
            <span className="selection-dot" aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="market-list-label">
        <span>Futures markets</span>
        <span>{PAIRS.length}</span>
      </div>
      <div className="pair-list">
        {list.length ? (
          list.map((p) => {
            const locked = !marketAllowed(catalog,p.symbol);
            return (
              <button
                key={p.symbol}
                aria-pressed={symbol === p.symbol}
                className={`pair-row ${symbol === p.symbol ? "selected" : ""} ${locked ? "locked" : ""}`}
                aria-label={`${p.name} ${marketTicker(p.symbol)} / USDT${locked ? `, access required` : ""}`}
                onClick={() => {
                  if (locked) onLocked();
                  else {
                    onPick(p.symbol);
                    setQuery("");
                  }
                }}
              >
                <MarketLogo ticker={p.ticker} />
                <span className="pair-copy">
                  <span className="pair-name">{p.name}</span>
                  <strong>
                    {marketTicker(p.symbol)}
                    <small>/ USDT</small>
                  </strong>
                </span>
                {locked ? (
                  <Icon name="lock" />
                ) : symbol === p.symbol ? (
                  <span className="selection-dot" aria-hidden="true" />
                ) : null}
              </button>
            );
          })
        ) : (
          <div className="empty-search">
            <Icon name="search" />
            <p>No markets found</p>
            <small>Try a name or ticker.</small>
            <button className="text-button" onClick={() => setQuery("")}>
              Clear search
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
// Overview chart: the selected timeframe and every smaller one as stacked
// bands, coloured by each timeframe's live momentum (forming candle included).
const BOX = { width: 700, height: 176 };
function SignalChart({
  timeframe,
  series,
  stale,
  loading,
}: {
  timeframe: Timeframe;
  series: Partial<Record<Timeframe, Candle[]>>;
  stale: boolean;
  loading: boolean;
}) {
  const parameters = useRuntime().strategy.parameters;
  const uid = useId().replace(/:/g, "");
  const layout = useMemo(() => bandLayout(timeframe, BOX), [timeframe]);
  const scores = useMemo(() => Object.fromEntries(layout.bands.map((band) => {
    const candles = series[band.timeframe];
    return [band.timeframe, candles?.length ? liveMomentum(candles, parameters) : null];
  })) as Partial<Record<Timeframe, number | null>>, [layout, series, parameters]);
  const ready = scores[timeframe] !== null && scores[timeframe] !== undefined;
  const [hover, setHover] = useState<Timeframe | null>(null);
  const focus = hover && layout.bands.some((b) => b.timeframe === hover) ? hover : null;
  // Draw from the smallest timeframe (back) to the selected one (front).
  const drawOrder = [...layout.bands].reverse();
  const describe = (tf: Timeframe) => {
    const score = scores[tf] ?? null;
    return `${TF_LABEL[tf]}: ${momentumWord(score)}${score === null ? "" : ` (${score > 0 ? "+" : ""}${Math.round(score * 100)})`}`;
  };
  return (
    <section className={`signal-chart momentum-bands ${stale ? "is-stale" : ""}`} aria-label="Momentum by timeframe">
      <header className="chart-toolbar">
        <p className="band-readout" aria-live="polite">{focus ? describe(focus) : ""}</p>
        <details className="chart-help">
          <summary aria-label="About this chart">
            <Icon name="info" />
          </summary>
          <p>
            The bottom band is the selected timeframe; each band above it is a smaller timeframe. Colours show each
            timeframe&apos;s momentum right now, open candle included: green up, blue undecided, red down, with teal and
            purple in between. Momentum averages EMA {parameters.emaLength} against the Bollinger middle line (SMA {parameters.bbLength}) and the
            MACD line against zero. It moves with the price; the confirmed direction only changes when a candle closes.
          </p>
        </details>
      </header>
      {ready ? (
        <div className="band-stage" onPointerLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} preserveAspectRatio="none" className="momentum-plot band-plot" role="img"
            aria-label={layout.bands.map((b) => describe(b.timeframe)).join(". ")}>
            <defs>
              {/* Each band sits on a backing that hides the bands behind it at the left and lets them show through as it fades. */}
              <linearGradient id={`band-${uid}-backing`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={layout.apex} y2="0">
                <stop offset="0" stopColor="var(--overview-background, #0e0e0e)" stopOpacity={1} />
                <stop offset="0.5" stopColor="var(--overview-background, #0e0e0e)" stopOpacity={0.9} />
                <stop offset="1" stopColor="var(--overview-background, #0e0e0e)" stopOpacity={0} />
              </linearGradient>
              {layout.bands.map((band, rank) => {
                const g = momentumGradient(scores[band.timeframe] ?? null, rank);
                return (
                  <linearGradient key={band.timeframe} id={`band-${uid}-${band.timeframe}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={layout.apex} y2="0">
                    <stop offset="0" style={{ stopColor: g.bright }} stopOpacity={g.opacity} />
                    <stop offset="0.55" style={{ stopColor: g.deep }} stopOpacity={g.opacity * 0.7} />
                    <stop offset="1" style={{ stopColor: g.deep }} stopOpacity={0} />
                  </linearGradient>
                );
              })}
            </defs>
            {drawOrder.map((band) => [
              <polygon key={`${band.timeframe}-backing`} points={band.points} style={{ fill: `url(#band-${uid}-backing)` }} />,
              <polygon key={band.timeframe} points={band.points} vectorEffect="non-scaling-stroke"
                className={`band ${band.selected ? "is-selected" : ""} ${focus && focus !== band.timeframe ? "is-dim" : ""}`}
                style={{ fill: `url(#band-${uid}-${band.timeframe})` }}
                onPointerEnter={() => setHover(band.timeframe)}>
                <title>{describe(band.timeframe)}</title>
              </polygon>,
            ])}
          </svg>
          {layout.bands.map((band) => (
            <span key={band.timeframe} aria-hidden="true" className={`band-label ${band.selected ? "is-selected" : ""}`}
              style={{ left: `${(band.shoulder / BOX.width) * 100}%`, top: `${(band.top / BOX.height) * 100}%` }}>
              {TF_LABEL[band.timeframe]}
              {band.selected && <small>Selected timeframe</small>}
            </span>
          ))}
        </div>
      ) : (
        <div className="chart-empty">
          <div className="chart-zero" />
          <span>{loading ? "Loading chart…" : "Chart unavailable"}</span>
        </div>
      )}
    </section>
  );
}
function SignalIntelligence({
  closedAt,
  snapshot,
  state,
  transition,
  stale,
  loading,
  tier,
  socialConnected,
  onRisk,
  onSettings,
}: {
  closedAt: number | null;
  snapshot: Snapshot;
  state: IndicatorState;
  transition: Transition;
  stale: boolean;
  loading: boolean;
  tier: MembershipTier;
  socialConnected: boolean;
  onRisk: () => void;
  onSettings: () => void;
}) {
  const parameters=useRuntime().strategy.parameters;
  const rows = snapshot.ready ? conditions(snapshot,parameters) : [];
  const tone = stale
    ? "neutral"
    : state === "UPTREND"
        ? "positive"
        : state === "DOWNTREND"
          ? "negative"
          : "neutral";
  const readingNote = !snapshot.ready ? "The reading will appear when data is available."
    : stale ? "This reading is delayed. It will update when the feed reconnects."
    : "The main trend uses completed candles. Early readings can still change.";
  return (
    <aside
      className="intelligence"
      id="signal-intelligence"
      aria-label="Signal intelligence"
    >
      <header className="panel-heading">
        <h2>Signal intelligence</h2>
      </header>
      <div className={`metrics-grid ${stale ? "is-stale" : ""}`}>
        {(rows.length
          ? rows
          : [
              { label: `EMA ${parameters.emaLength} vs BB middle` },
              { label: "MACD line" },
            ]
        ).map((row) => (
          <article className={`metric-card ${"tone" in row && !stale ? row.tone : ""}`} key={row.label}>
            <h3>{row.label}</h3>
            {"display" in row ? (
              <>
                <div className="metric-value">{row.display}</div>
                <p>{row.text} <span className="metric-detail">· {row.detail}</span></p>
              </>
            ) : (
              <>
                <div className="metric-value empty-value">···</div>
                <p>{loading ? "Connecting" : "No data"}</p>
              </>
            )}
          </article>
        ))}
        <article
          className={`metric-card candle-card wide ${tone} ${transition.phase === "live" && !stale && snapshot.ready ? "transition-live" : ""}`}
        >
          <h3>Candle status</h3>
          <div className="metric-value">
            {!snapshot.ready
              ? "···"
              : stale
                ? "Delayed"
                : transition.phase === "live"
                  ? "Live"
                  : "Closed"}
          </div>

          {snapshot.ready && !stale && (
            <>
              <p>{transition.phase === "live" ? "Closes at" : "Closed at"}</p>
              {closedAt !== null ? (
                <time
                  className="candle-closed-at"
                  dateTime={new Date(closedAt).toISOString()}
                  title={`Candle ${transition.phase === "live" ? "closes" : "closed"} ${new Date(closedAt).toLocaleString()} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`}
                >
                  <span>{new Intl.DateTimeFormat("en", { month: "short", day: "2-digit" }).format(closedAt)}</span>
                  <span>· {new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(closedAt)}</span>
                  <span>· Local time</span>
                </time>
              ) : <span className="candle-closed-at">Unavailable</span>}
            </>
          )}
        </article>
      </div>
      <section className="state-explainer" aria-label="Why this state">
        <header className="panel-heading">
          <h3>Why this state</h3>
        </header>
        <p>
          Uptrend when both checks point up, Downtrend when both point down. Anything else is No confirmed trend. Only completed candles count.
        </p>
        <ul>
          {rows.length ? (
            rows.map((row) => (
              <li key={row.label}>
                <i className={`status-dot ${stale ? "neutral" : row.tone}`} />
                <span>{row.label}</span>
                <span>{row.text}</span>
              </li>
            ))
          ) : (
            <li className="waiting-conditions">Waiting for market data.</li>
          )}
        </ul>
        {rows.length > 0 && <p className="state-result">{ruleResult(rows)}</p>}
        {readingNote && <p>{readingNote}</p>}
        <p className="state-disclaimer">
          Early readings can change before the candle closes. The confirmed record stays unchanged.
        </p>
      </section>
      <div className="intelligence-footer">
        <button
          className={`social-status ${tier === "Pro" && socialConnected ? "active" : ""}`}
          onClick={onSettings}
        >
          {tier === "Pro" ? (
            <i className={`status-dot ${socialConnected ? "positive" : "neutral"}`} />
          ) : (
            <Icon name="lock" />
          )}
          <span>
            <strong>
              {tier === "Pro"
                ? socialConnected ? "Social Pulse is active" : "Social Pulse is unavailable"
                : STATIC_EDITION ? "Social Pulse is not in the web preview" : "Social Pulse is locked"}
            </strong>
            <small>
              {tier === "Pro"
                ? socialConnected
                  ? "Activity and sentiment included."
                  : "A live data connection is needed."
                : STATIC_EDITION ? "It comes with the full release." : "Explore activity and sentiment with Pro."}
            </small>
          </span>
          <Icon name="arrow" />
        </button>
        <button className="notice-button" onClick={onRisk}>
          <Icon name="info" />
          Risk, regulatory and data notice
        </button>
      </div>
    </aside>
  );
}

export default function Dashboard({
  accountName,
}: {
  accountName: string | null;
}) {
  const { viewportRef, contentRef } = useDashboardFit();
  const catalog=useRuntime(), PAIRS=catalog.markets;
  const tier:MembershipTier=catalog.access.plan??"Starter";
  const [symbol, setSymbol] = useState(PAIRS.find(p=>marketAllowed(catalog,p.symbol))?.symbol??PAIRS[0]?.symbol??"BTCUSDT");
  const [timeframe, setTimeframe] = useState<Timeframe>("1h");
  const [hydrated, setHydrated] = useState(false);
  const [sampleSocial, setSampleSocial] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [panel, setPanel] = useState<"markets" | "risk" | null>(
    null,
  );
  useEffect(() => {
    const syncTab = (event?: Event) => {
      const tab = workspaceTabFromHash(window.location.hash);
      setActiveTab(tab);
      setPanel(null);
      if (event) requestAnimationFrame(() => {
        document.getElementById(`panel-${tab}`)?.focus({ preventScroll: true });
      });
    };
    syncTab();
    window.addEventListener("hashchange", syncTab);
    window.addEventListener("popstate", syncTab);
    return () => {
      window.removeEventListener("hashchange", syncTab);
      window.removeEventListener("popstate", syncTab);
    };
  }, []);
  function selectTab(tab: WorkspaceTab, focusPanel = true) {
    setActiveTab(tab);
    setPanel(null);
    if (window.location.hash !== `#${tab}`) window.history.pushState(null, "", `#${tab}`);
    requestAnimationFrame(() => {
      const destination = document.getElementById(`panel-${tab}`);
      if (focusPanel) destination?.focus({ preventScroll: true });
      destination?.scrollTo({ top: 0 });
      if (window.matchMedia("(max-width: 1080px)").matches) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    });
  }
  const [clock, setClock] = useState("--:--:--");
  const [timezone, setTimezone] = useState("Local time");
  // Restore the last market and timeframe after hydration. localStorage only
  // exists in the browser, so this cannot run during the server render.
  useEffect(() => {
    try {
      const pair = localStorage.getItem("sentinel-market");
      if (
        PAIRS.some(p=>p.symbol===pair&&marketAllowed(catalog,p.symbol))
      )
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from browser storage
        setSymbol(pair!);
      const tf = localStorage.getItem("sentinel-timeframe");
      if (
        Object.hasOwn(TF_LABEL, tf ?? "") &&
        catalog.access.timeframes.includes(tf as Timeframe)
      )
        setTimeframe(tf as Timeframe);
    } catch {
      /* Storage can be disabled in private browsers. */
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, on mount
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("sentinel-market", symbol);
      localStorage.setItem("sentinel-timeframe", timeframe);
    } catch {}
  }, [symbol, timeframe, hydrated]);
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    // The visitor's time zone is only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only value, set once after hydration
    setTimezone(
      Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " "),
    );
    const tick = () => setClock(fmt.format(new Date()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  // The runtime catalog can change while the page is open (plan change,
  // market disabled in Admin). Move off anything that is no longer allowed.
  useEffect(()=>{
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to catalog updates from the server
    if(!marketAllowed(catalog,symbol))setSymbol(PAIRS.find(p=>marketAllowed(catalog,p.symbol))?.symbol??PAIRS[0]?.symbol??"BTCUSDT");
    if(!marketAllowed(catalog,symbol,timeframe)){const next=PAIRS.find(p=>p.symbol===symbol)?.timeframes.find(tf=>catalog.access.timeframes.includes(tf));if(next)setTimeframe(next);}
  },[catalog,PAIRS,symbol,timeframe]);
  const pair = PAIRS.find((p) => p.symbol === symbol)??{symbol,name:"No active markets",ticker:""};
  const feed = useMarketFeed(symbol, timeframe);
  const [timeframeStates, setTimeframeStates] = useState<{ symbol: string; states: Partial<Record<Timeframe, IndicatorState>>; candles: Partial<Record<Timeframe, Candle[]>> }>({ symbol, states: {}, candles: {} });
  const reportState = useCallback((sym: string, tf: Timeframe, next: IndicatorState, candles?: Candle[]) => setTimeframeStates(prev => {
    const same = prev.symbol === sym;
    const states = same ? prev.states : {}, all = same ? prev.candles : {};
    if (states[tf] === next && all[tf] === candles && same) return prev;
    const nextCandles = { ...all };
    if (candles?.length) nextCandles[tf] = candles; else delete nextCandles[tf];
    return { symbol: sym, states: { ...states, [tf]: next }, candles: nextCandles };
  }), []);
  useAllMarketRecording();
  const social = useSocialFeed(pair.ticker, catalog.access.social ? "Pro" : "Starter", sampleSocial);
  const state = feed.state;
  const stateClass =
    state === "UPTREND"
      ? "uptrend"
      : state === "DOWNTREND"
        ? "downtrend"
        : state === "UNAVAILABLE"
          ? "unavailable"
          : "undecided";
  const current = feed.data?.candles.at(-1);
  function chooseTier(next: MembershipTier) { window.location.href="/account?plan="+next; }
  const close = () => setPanel(null);

  const stateLabel = feed.loading
    ? "Reading the market"
    : feed.stale
      ? "Data delayed"
      : state === "UNAVAILABLE"
        ? feed.trendError ? "Trend data unavailable" : "Checking the latest close"
        : state === "NO CONFIRMED TREND"
          ? "No confirmed trend"
          : state === "UPTREND"
            ? "Uptrend"
            : "Downtrend";
  const pick = (next: string) => {
    setSymbol(next);
    selectTab("overview");
  };
  return (
    <main className={`app ${stateClass}`}>
      <a href={`#panel-${activeTab}`} className="skip-link">
        Skip to content
      </a>
      <header className="app-header">
        <div className="brand-zone">
          <button
            className="icon-button mobile-menu"
            aria-label="Choose a market"
            onClick={() => setPanel("markets")}
          >
            <Icon name="menu" />
          </button>
          <Link href="/" aria-label="Sentinel dashboard">
            <Brand />
          </Link>
        </div>
        <WorkspaceTabs active={activeTab} onSelect={(tab) => selectTab(tab, false)} />
        <div className="header-actions">
          <span className="network-label">Perpetual futures</span>
          {STATIC_EDITION ? (
            <span className="account-link web-preview-label" title="Browser-only preview. Accounts come with the full release.">Web preview</span>
          ) : (
            <>
              {catalog.access.role!=="user"&&<Link className="account-link" href="/admin">Admin</Link>}
              <a
                className="account-link"
                href={accountName ? "/account" : "/login"}
                aria-label={accountName ? "Account" : "Log in"}
              >
                <Icon name="user" />
                <span>{accountName ? "Account" : "Log in"}</span>
              </a>
            </>
          )}
        </div>
      </header>
      <div className="app-shell">
        <aside className="market-rail" aria-label="Market selector">
          <div className="rail-top">
            <h2>Markets</h2>
            <span className="badge">Futures</span>
          </div>
          <MarketList
            symbol={symbol}
            onPick={pick}
            onLocked={() => selectTab("settings")}
          />
          <div className="rail-footer">
            <button
              className="plan-switch"
              onClick={() => selectTab("settings")}
              aria-label="View membership"
            >
              <span className="plan-symbol">S</span>
              <span>
                {STATIC_EDITION?"Web preview":catalog.access.source==="staff"?"Staff access":catalog.access.plan??"Preview"}
                <small>{STATIC_EDITION?"All markets open":catalog.access.source}</small>
              </span>
              <Icon name="chevron" />
            </button>
          </div>
        </aside>
        <div className="workspace" id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" hidden={activeTab !== "overview"} tabIndex={0}>
          <div className="workspace-title">
            <div className="breadcrumb">
              <span>Markets</span>
              <span>/</span>
              <span>{marketTicker(pair.symbol)} / USDT</span>
            </div>
            <button className="risk-inline" onClick={() => setPanel("risk")}>
              <Icon name="info" />
              Market information only
            </button>
          </div>
          <section className="market-controls" aria-label="Market controls">
            <h1 className="sr-only">{pair.name} market overview</h1>
            <button
              className="selected-market"
              aria-label="Choose a market"
              onClick={() => setPanel("markets")}
            >
              <MarketLogo ticker={pair.ticker} />
              <span>
                <strong className="market-name">
                  {pair.name}
                  <Icon name="chevron" />
                </strong>
                <small>
                  {marketTicker(pair.symbol)} / USDT <span>Perpetual futures</span>
                </small>
              </span>
            </button>
            <div className="local-clock">
              <Icon name="clock" />
              <time title={timezone} aria-label={`Local time in ${timezone}`}>
                {clock}
              </time>
            </div>
          </section>
          <div className="dashboard-viewport" ref={viewportRef}>
            <div className="dashboard-grid" ref={contentRef}>
              <div className="market-column">
                <TimeframeButtons
                  symbol={symbol}
                  selected={timeframe}
                  selectedState={state}
                  selectedCandles={feed.data?.candles}
                  loading={feed.loading}
                  onSelect={setTimeframe}
                  onLocked={() => selectTab("settings")}
                  onState={reportState}
                />
                <section
                  className="overview-panel"
                  id="market-view"
                  aria-label={`${pair.name} ${TF_LABEL[timeframe]} market state`}
                >
                  <div className="quote-block">
                    <div className="quote-header">
                      <span
                        className={`feed-badge ${feed.stale ? "delayed" : ""}`}
                      >
                        <i
                          className={`status-dot ${feed.stale ? "neutral" : feed.data ? "positive" : "neutral"}`}
                        />
                        {feed.stale
                          ? "Delayed"
                          : feed.data
                            ? "Updating"
                            : feed.loading
                              ? "Connecting"
                              : "Offline"}
                      </span>
                      <span>
                        Perpetual futures <small>/ USDT</small>
                      </span>
                    </div>
                    <div className={`price ${!current ? "price-empty" : ""}`}>
                      {current
                        ? priceText(current.close)
                        : feed.loading
                          ? "Connecting…"
                          : "No data"}
                    </div>
                    {feed.error && (
                      <button className="feed-error" onClick={feed.retry}>
                        <Icon name="refresh" />
                        <span>{feed.error}</span>Retry
                      </button>
                    )}
                  </div>
                  <div className="state-summary">
                    <div className="state-summary-text">
                      <div className="state-label trend-heading">
                        Direction
                      </div>
                      <h2 aria-live="polite">{stateLabel}</h2>
                      {feed.trendError && <button className="feed-error" onClick={feed.retryConfirmation}><Icon name="refresh" /><span>{feed.trendError}</span>Retry</button>}
                    </div>
                    <LiveMovement
                      historyAction={performance => <TrendHistory state={state} events={feed.events} performance={performance} onRefresh={feed.refreshHistory} recovered={feed.recoveredReading} />}
                      sampledAt={feed.data?.fetchedAt}
                      symbol={pair.symbol}
                      accountName={accountName}
                      recording={feed.recording}
                      state={state}
                      price={current?.close}
                      now={feed.now}
                      stale={feed.stale}
                      transition={feed.transition}
                      timeframe={timeframe}
                    />
                    <MomentumScale selected={timeframe} state={state} stale={feed.stale}
                      states={timeframeStates.symbol === symbol ? timeframeStates.states : {}} />
                  </div>
                  <SignalChart
                    timeframe={timeframe}
                    series={timeframeStates.symbol === symbol ? timeframeStates.candles : {}}
                    stale={feed.stale}
                    loading={feed.loading}
                  />
                </section>
              </div>
              <SignalIntelligence
                closedAt={feed.closedAt}
                snapshot={feed.snapshot}
                state={state}
                transition={feed.transition}
                stale={feed.stale}
                loading={feed.loading}
                tier={catalog.access.social ? "Pro" : "Starter"}
                socialConnected={
                  !!social.data && social.data.source !== "sample"
                }
                onRisk={() => setPanel("risk")}
                onSettings={() => selectTab("settings")}
              />
              {catalog.access.social ? (
                <SocialPulse data={social.data} loading={social.loading} />
              ) : (
                <section
                  className="social-pulse locked-pulse"
                  aria-label="Social Pulse"
                >
                  <header>
                    <h2>Social Pulse</h2>
                  </header>
                  <div className="locked-social">
                    <div className="locked-symbol">
                      <Icon name="lock" />
                    </div>
                    <div>
                      <h3>A wider view of the market.</h3>
                      <p>
                        {STATIC_EDITION
                          ? "Social activity and sentiment come with the full release."
                          : "Explore social activity and sentiment alongside the signal."}
                      </p>
                    </div>
                    <button
                      className="secondary-button"
                      onClick={() => selectTab("settings")}
                    >
                      {STATIC_EDITION ? "About the preview" : "Explore Pro"} <Icon name="arrow" />
                    </button>
                  </div>
                </section>
              )}
            </div>
          </div>
          <footer className="workspace-footer">
            <span>
              Sentinel <span>/</span> Signal intelligence
            </span>
            <span>Not a forecast or recommendation.</span>
          </footer>
        </div>
        {WORKSPACE_TABS.filter((tab) => tab.id !== "overview").map((tab) => (
          <section
            key={tab.id}
            className="workspace-page"
            id={`panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${tab.id}`}
            hidden={activeTab !== tab.id}
            tabIndex={0}
          >
            {tab.id === "settings" && <SettingsPage tier={tier} onTierChange={chooseTier} sampleSocial={sampleSocial} onSampleSocialChange={setSampleSocial} accountName={accountName} />}
            {tab.id === "training" && <TrainingPage onOverview={() => selectTab("overview")} />}
            {tab.id === "about" && <AboutPage onNotice={() => setPanel("risk")} />}
            {tab.id === "help" && <HelpPage onSettings={() => selectTab("settings")} onRetry={() => { feed.retry(); selectTab("overview"); }} />}
          </section>
        ))}
      </div>
      <Dialog
        open={panel === "markets"}
        onClose={close}
        title="Choose a market"
        kicker="Futures markets"
        className="markets-dialog"
      >
        <MarketList
          symbol={symbol}
          onPick={pick}
          onLocked={() => selectTab("settings")}
        />
      </Dialog>

      <Dialog
        open={panel === "risk"}
        onClose={close}
        title="Risk & data notice"
        kicker="Before you use Sentinel"
        className="risk-dialog"
      >
        <RiskNotice />
      </Dialog>
    </main>
  );
}
