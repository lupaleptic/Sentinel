"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  TF_LABEL,
  INTERVAL_MS,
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
import type { TrendEvent, TrendState } from "../lib/trend-engine";
import { chartTimeline, stateName } from "../lib/chart-timeline";
import { crossoverLines, smoothPath } from "../lib/crossover-lines";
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
const stateClass = (state: TrendState | null) =>
  state === "UPTREND" ? "up" : state === "DOWNTREND" ? "down" : state === null ? "unknown" : "neutral";
const formatPrice = (price: number) =>
  price.toLocaleString(undefined, { maximumFractionDigits: price >= 100 ? 2 : price >= 1 ? 4 : 8 });
// Time-axis label format follows the span the chart covers (60 candles).
const AXIS_FORMAT: Record<Timeframe, Intl.DateTimeFormatOptions> = {
  "1m": { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  "5m": { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  "15m": { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  "30m": { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  "1h": { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  "4h": { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  "12h": { day: "numeric", month: "short" },
  "1d": { day: "numeric", month: "short" },
};
const AXIS_TICKS = 5;
function axisLabels(count: number, endTime: number | null, timeframe: Timeframe) {
  if (count < 2 || endTime === null) return [];
  const fmt = new Intl.DateTimeFormat(undefined, AXIS_FORMAT[timeframe]);
  const step = INTERVAL_MS[timeframe];
  return Array.from({ length: AXIS_TICKS }, (_, k) => {
    const index = Math.round((k * (count - 1)) / (AXIS_TICKS - 1));
    const time = endTime - (count - 1 - index) * step;
    return { position: index / (count - 1), time, label: fmt.format(time) };
  });
}
function SignalChart({
  snapshot,
  loading,
  stale,
  endTime,
  timeframe,
  forming,
  previewState,
  events,
  confirmedState,
  coverageFrom,
  candles,
}: {
  snapshot: Snapshot;
  loading: boolean;
  stale: boolean;
  endTime: number | null;
  timeframe: Timeframe;
  forming: boolean;
  previewState: TrendState | null;
  events: TrendEvent[];
  confirmedState: TrendState | null;
  coverageFrom: number | null;
  candles: Candle[];
}) {
  const chartRef = useRef<HTMLElement>(null);
  const plotRef = useRef<SVGSVGElement>(null);
  const { emaLength, bbLength } = useRuntime().strategy.parameters;
  // EMA (solid) and the Bollinger middle line (dashed) for the last 60 candles.
  const lines = useMemo(() => crossoverLines(candles, endTime, 60, emaLength, bbLength), [candles, endTime, emaLength, bbLength]);
  const ready = snapshot.ready && lines !== null;
  const count = lines?.ema.length ?? 0;
  const ticks = ready ? axisLabels(count, endTime, timeframe) : [];
  const timeline = useMemo(
    () => (ready ? chartTimeline(count, endTime, timeframe, forming, events, confirmedState, coverageFrom) : []),
    [ready, count, endTime, timeframe, forming, events, confirmedState, coverageFrom],
  );
  const uid = useId().replace(/:/g, "");
  const gradientId = `trend-colour-${uid}`, maskId = `trend-mask-${uid}`;
  // Colour the line by the confirmed state at each candle: red (down), blue
  // (no confirmed trend), green (up). Each change blends over two candles.
  const gradientStops = useMemo(() => {
    if (timeline.length < 2) return [];
    const colour = (i: number) => {
      const p = timeline[i];
      const state = p.forming ? previewState ?? timeline[i - 1]?.state ?? null : p.state;
      return state === "UPTREND" ? "var(--green)" : state === "DOWNTREND" ? "var(--red)" : state === null ? "#8a8a8a" : "var(--blue)";
    };
    const blendFrom = new Set(timeline.filter(p => p.change && p.index > 0).map(p => p.index - 1));
    return timeline
      .filter(p => !blendFrom.has(p.index) || p.index === 0)
      .map(p => ({ offset: p.index / (timeline.length - 1), colour: colour(p.index) }));
  }, [timeline, previewState]);
  const lastColour = gradientStops.at(-1)?.colour;
  // A new market/timeframe or fresh candle invalidates the cursor position,
  // so the cursor only counts while it belongs to the current chart.
  const cursorKey = `${endTime}|${timeframe}`;
  const [cursorAt, setCursorAt] = useState<{ key: string; index: number } | null>(null);
  const cursor = cursorAt?.key === cursorKey ? cursorAt.index : null;
  const setCursor = (index: number | null) => setCursorAt(index === null ? null : { key: cursorKey, index });
  const [tip, setTip] = useState({ left: 0, nearRight: false });
  const tipLeft = tip.left;
  const active = cursor !== null && cursor < timeline.length ? timeline[cursor] : null;
  const xAt = (i: number) => 12 + (i / Math.max(1, count - 1)) * 676;
  const tooltipFormat = useMemo(
    () => new Intl.DateTimeFormat(undefined, timeframe === "1d" || timeframe === "12h"
      ? { weekday: "short", day: "numeric", month: "short", year: "numeric", ...(timeframe === "12h" ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}) }
      : { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    [timeframe],
  );
  const closeFormat = useMemo(() => new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), []);
  // Position the tooltip over the cursor in section coordinates (the
  // dashboard may be CSS-scaled, so convert through the SVG's screen matrix).
  const placeTip = (i: number) => {
    const svg = plotRef.current, chart = chartRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !chart || !ctm) return;
    const screenX = new DOMPoint(xAt(i), 0).matrixTransform(ctm).x;
    const box = chart.getBoundingClientRect();
    const scale = box.width / (chart.offsetWidth || box.width) || 1;
    const left = (screenX - box.left) / scale;
    setTip({ left, nearRight: left > chart.offsetWidth - 110 });
  };
  const moveTo = (i: number | null) => {
    if (i === null || !count) { setCursor(null); return; }
    const next = Math.max(0, Math.min(count - 1, i));
    setCursor(next);
    placeTip(next);
  };
  const onPointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const ctm = event.currentTarget.getScreenCTM();
    if (!ctm || count < 2) return;
    const x = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse()).x;
    moveTo(Math.round(((x - 12) / 676) * (count - 1)));
  };
  const onKey = (event: React.KeyboardEvent<SVGSVGElement>) => {
    const last = count - 1;
    const keys: Record<string, number | null> = {
      ArrowLeft: (cursor ?? last + 1) - 1, ArrowRight: (cursor ?? last - 1) + 1, Home: 0, End: last, Escape: null,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    moveTo(keys[event.key]);
  };
  // The viewBox is 700 wide and as tall as the plot's own shape, so the chart
  // uses all the space it is given. Keep the axis aligned with the line.
  const [viewHeight, setViewHeight] = useState(176);
  useLayoutEffect(() => {
    const chart = chartRef.current;
    const plot = chart?.querySelector<SVGSVGElement>('svg.momentum-plot');
    if (!chart || !plot) return;
    const place = () => {
      const w = plot.clientWidth, h = plot.clientHeight;
      if (!w || !h) return;
      const vh = Math.round(Math.min(640, Math.max(176, (700 * h) / w)));
      setViewHeight(vh);
      const scale = Math.min(w / 700, h / vh);
      chart.style.setProperty("--axis-left", `${((w - 700 * scale) / 2 + 12 * scale).toFixed(1)}px`);
      chart.style.setProperty("--axis-width", `${(676 * scale).toFixed(1)}px`);
    };
    const observer = new ResizeObserver(place);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [ready]);
  const bottom = viewHeight - 16;
  useLayoutEffect(() => {
    const chart = chartRef.current;
    const plot = chart?.querySelector<SVGSVGElement | HTMLDivElement>('svg.momentum-plot, .chart-empty');
    const summary = chart?.closest('.overview-panel')?.querySelector<HTMLElement>('.state-summary');
    const text = summary?.querySelector<HTMLElement>('.state-summary-text');
    if (!chart || !plot || !summary || !text) return;
    let frame = 0;
    const alignDirection = () => {
      frame = 0;
      const bounds = plot.getBoundingClientRect();
      if (!plot.clientWidth || !plot.clientHeight || !bounds.width) return;
      const dashboardScale = bounds.width / plot.clientWidth;
      const plotScale = Math.min(bounds.width / 700, bounds.height / (700 * plot.clientHeight / plot.clientWidth));
      const lineLeft = bounds.left + (bounds.width - 700 * plotScale) / 2 + 12 * plotScale;
      const contentLeft = summary.getBoundingClientRect().left + parseFloat(getComputedStyle(summary).paddingLeft) * dashboardScale;
      const inset = Math.min(Math.max(0, (lineLeft - contentLeft) / dashboardScale), Math.max(0, text.clientWidth - 310));
      const value = `${Math.round(inset * 2) / 2}px`;
      if (summary.style.getPropertyValue('--direction-inset') !== value) summary.style.setProperty('--direction-inset', value);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(alignDirection); };
    const observer = new ResizeObserver(schedule);
    observer.observe(plot);
    observer.observe(summary);
    observer.observe(text);
    alignDirection();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      summary.style.removeProperty('--direction-inset');
    };
  }, [ready]);
  // Both lines share one price scale, padded so neither touches the edges.
  const geometry = useMemo(() => {
    if (!lines) return null;
    const n = lines.ema.length, x = (i: number) => 12 + (i / Math.max(1, n - 1)) * 676;
    const all = [...lines.ema, ...lines.basis];
    const low = Math.min(...all), high = Math.max(...all), pad = (high - low) * 0.08 || Math.abs(high) * 0.001 || 1;
    const top = 18, base = bottom - 10;
    const y = (v: number) => base - ((v - (low - pad)) / (high - low + 2 * pad)) * (base - top);
    const ema: [number, number][] = lines.ema.map((v, i) => [x(i), y(v)]);
    const basis: [number, number][] = lines.basis.map((v, i) => [x(i), y(v)]);
    const emaPath = smoothPath(ema), basisPath = smoothPath(basis);
    // The gap between the lines fades from the trend colour at the EMA line to
    // the background at the dashed line. The mask stacks nested bands that all
    // start at the EMA line and reach a little further each time, so the fade
    // follows the curves with no seams.
    const gapPath = `${emaPath} L${smoothPath([...basis].reverse()).slice(1)} Z`;
    const LAYERS = 16, reversedEma = [...ema].reverse();
    const fade = Array.from({ length: LAYERS }, (_, j) => {
      const t = (j + 1) / LAYERS;
      const edge = ema.map(([px, py], i): [number, number] => [px, py + (basis[i][1] - py) * t]);
      return `${smoothPath(edge)} L${smoothPath(reversedEma).slice(1)} Z`;
    });
    // The area under the EMA line, down to the baseline, carries the same
    // colours and fades out towards the bottom.
    const areaPath = `${emaPath} L${ema[n - 1][0]},${bottom} L${ema[0][0]},${bottom} Z`;
    return { ema, basis, emaPath, basisPath, gapPath, fade, areaPath, top: Math.min(...ema.map((p) => p[1])) };
  }, [lines, bottom]);
  const emaPoints = geometry?.ema ?? [], basisPoints = geometry?.basis ?? [];
  return (
    <section
      ref={chartRef}
      className={`signal-chart ${stale ? "is-stale" : ""}`}
      aria-label="EMA 5 and Bollinger middle line"
    >
      <header className="chart-toolbar">
        <details className="chart-help">
          <summary aria-label="About direction">
            <Icon name="info" />
          </summary>
          <p>
            The solid line is EMA {emaLength} and the dashed line is the Bollinger middle line (SMA {bbLength}) of close.
            EMA above the middle line supports an uptrend, below it a downtrend; the MACD line must agree.
            The colour shows the confirmed trend at each candle: red downtrend, blue no confirmed trend, green uptrend.
            The last point can move while the candle is open; the trend updates after the candle closes.
          </p>
        </details>
      </header>
      {ready ? (
        <svg
          ref={plotRef}
          viewBox={`0 0 700 ${viewHeight}`}
          role="img"
          aria-label="Recent EMA and Bollinger middle line, coloured by trend"
          aria-describedby="momentum-cursor-help"
          tabIndex={0}
          className="momentum-plot"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => moveTo(null)}
          onKeyDown={onKey}
          onBlur={() => moveTo(null)}
        >
          <title>EMA and Bollinger middle line</title>
          <defs>
            {gradientStops.length > 0 && (
              <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="12" y1="0" x2="688" y2="0">
                {gradientStops.map((stop, k) => (
                  <stop key={k} offset={stop.offset} stopColor={stop.colour} />
                ))}
              </linearGradient>
            )}
            <linearGradient id={`${maskId}-fall`} gradientUnits="userSpaceOnUse" x1="0" y1={geometry?.top ?? 0} x2="0" y2={bottom}>
              <stop offset="0" stopColor="#fff" stopOpacity={0.42} />
              <stop offset="0.45" stopColor="#fff" stopOpacity={0.14} />
              <stop offset="1" stopColor="#fff" stopOpacity={0} />
            </linearGradient>
            <mask id={`${maskId}-area`} maskUnits="userSpaceOnUse" x="0" y="0" width="700" height={viewHeight}>
              <rect x="0" y="0" width="700" height={viewHeight} fill={`url(#${maskId}-fall)`} />
            </mask>
            <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="700" height={viewHeight}>
              {geometry?.fade.map((d, k) => <path key={k} d={d} fill="#fff" fillOpacity={0.1} />)}
            </mask>
          </defs>
          <path d={`M12 ${bottom}H688`} className="chart-grid" />
          <path d={geometry?.areaPath} className="cross-area" mask={`url(#${maskId}-area)`}
            style={gradientStops.length ? { fill: `url(#${gradientId})` } : undefined} />
          <path d={geometry?.gapPath} className="cross-gap" mask={`url(#${maskId})`}
            style={gradientStops.length ? { fill: `url(#${gradientId})` } : undefined} />
          <path d={geometry?.basisPath} className="cross-basis" />
          <path d={geometry?.emaPath} className="cross-ema" style={gradientStops.length ? { stroke: `url(#${gradientId})` } : undefined} />
          {basisPoints.length > 0 && <circle cx={basisPoints.at(-1)![0]} cy={basisPoints.at(-1)![1]} r="2.5" className="cross-basis-tip" />}
          {emaPoints.length > 0 && (
            <g className="signal-tip-pulse" style={lastColour ? { fill: lastColour } : undefined}>
              <circle cx={emaPoints.at(-1)![0]} cy={emaPoints.at(-1)![1]} r="13" className="signal-tip-halo" />
              <circle cx={emaPoints.at(-1)![0]} cy={emaPoints.at(-1)![1]} r="5.5" className="signal-tip" />
            </g>
          )}
          {active && (
            <g className="chart-cursor" pointerEvents="none">
              <line x1={xAt(active.index)} x2={xAt(active.index)} y1="12" y2={bottom} />
              <circle cx={xAt(active.index)} cy={emaPoints[active.index]?.[1] ?? bottom / 2} r="5.5" />
            </g>
          )}
        </svg>
      ) : (
        <div className="chart-empty">
          <div className="chart-zero" />
          <span>{loading ? "Loading chart…" : "Chart unavailable"}</span>
        </div>
      )}
      <p id="momentum-cursor-help" className="sr-only">
        Move the pointer over the chart, or focus it and use the arrow keys, to see the date and confirmed trend for each candle.
      </p>
      {active && (
        <div
          className={`chart-tooltip ${tipLeft < 110 ? "is-left" : ""} ${tip.nearRight ? "is-right" : ""}`}
          style={{ left: `${tipLeft}px` }}
          role="status"
          aria-live="polite"
        >
          <time dateTime={new Date(active.openTime).toISOString()}>
            {tooltipFormat.format(active.openTime)}
            {timeframe !== "1d" && `–${closeFormat.format(active.confirmTime)}`}
          </time>
          {active.forming ? (
            <>
              <strong className="is-forming">Forming candle</strong>
              <small>Not confirmed yet{previewState ? ` · leaning ${stateName(previewState).toLowerCase()}` : ""}</small>
            </>
          ) : (
            <>
              <strong className={`is-${stateClass(active.state)}`}>{stateName(active.state)}</strong>
              {active.change ? (
                <small>
                  Became {stateName(active.change.state).toLowerCase()} at this close
                  {active.change.state !== "NO CONFIRMED TREND" ? ` · ${formatPrice(active.change.price)}` : ""}
                </small>
              ) : active.state === null ? (
                <small>Before Sentinel&apos;s recorded history</small>
              ) : null}
            </>
          )}
        </div>
      )}
      {ticks.length > 0 && (
        <div className="chart-axis" aria-hidden="true">
          {ticks.map((t, k) => (
            <span
              key={k}
              className={k === 0 ? "is-first" : k === ticks.length - 1 ? "is-last" : undefined}
              style={{ left: `${t.position * 100}%` }}
            >
              <time dateTime={new Date(t.time).toISOString()}>{t.label}</time>
            </span>
          ))}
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
  const [timeframeStates, setTimeframeStates] = useState<{ symbol: string; states: Partial<Record<Timeframe, IndicatorState>> }>({ symbol, states: {} });
  const reportState = useCallback((sym: string, tf: Timeframe, next: IndicatorState) => setTimeframeStates(prev => {
    const states = prev.symbol === sym ? prev.states : {};
    return states[tf] === next && prev.symbol === sym ? prev : { symbol: sym, states: { ...states, [tf]: next } };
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
                    snapshot={feed.preview?.snapshot ?? feed.snapshot}
                    loading={feed.loading}
                    stale={feed.stale}
                    endTime={feed.chartEndTime}
                    timeframe={timeframe}
                    forming={!!feed.preview}
                    previewState={feed.preview?.state ?? null}
                    events={feed.events}
                    confirmedState={feed.confirmedState}
                    coverageFrom={feed.coverageFrom}
                    candles={feed.data?.candles ?? []}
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
