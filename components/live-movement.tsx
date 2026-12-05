import {useRuntime} from './runtime-provider';
import { useState, type ReactNode } from "react";
import {
  elapsedSince,
  type Recording,
} from "../lib/live-reference";
import type { Transition } from "../lib/market-data";
import type { IndicatorState } from "../lib/signals";
import { TF_LABEL, type Timeframe } from "../lib/config";
import { Icon } from "./primitives";
import { performanceSnapshot, type PerformanceSnapshot } from "../lib/performance-share";
import { PerformanceShareDialog } from "./performance-share-dialog";

export function LiveMovement({
  symbol,
  accountName,
  recording,
  price,
  sampledAt,
  now,
  stale,
  state,
  transition,
  timeframe,
  historyAction,
}: {
  symbol: string;
  accountName: string | null;
  recording: Recording | null;
  price?: number;
  sampledAt?: number;
  now: number;
  stale: boolean;
  state: IndicatorState;
  transition: Transition;
  timeframe: Timeframe;
  historyAction?: (performance: PerformanceSnapshot | null) => ReactNode;
}) {
  const [sharedSnapshot, setSharedSnapshot] = useState<PerformanceSnapshot | null>(null);
  const catalog=useRuntime();
  const shareable = performanceSnapshot({ market: catalog.markets.find(m=>m.symbol===symbol), version:catalog.strategy.version, symbol, recording, price, sampledAt, now, stale, state, transition, timeframe });
  const reference = shareable ? recording!.reference! : null;
  const available = Boolean(shareable && reference);
  const unmeasured = state === "NO CONFIRMED TREND" && recording?.status === "ready" && !recording.reference;
  const percentage = shareable?.percentage ?? null;
  const tone = shareable?.tone ?? "neutral";
  const date = reference ? new Intl.DateTimeFormat(undefined, {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(reference.recordedAt) : "";
  const empty = stale ? "Price delayed" : recording?.reference && sampledAt !== undefined && sampledAt < recording.reference.recordedAt
    ? "Updating price…" : !recording ? "Checking confirmation…" : recording.status === "unavailable"
    ? "Updating confirmation…" : "Starting point unavailable";
  return (
    <section
      className="live-movement"
      aria-label={`Price performance on ${TF_LABEL[timeframe]}`}
    >
      <div className="movement-actions">
        {historyAction?.(shareable)}
        {available && reference && (
          <button type="button" className="movement-share-button"
            aria-label="Share price performance" aria-haspopup="dialog"
            title="Share price performance"
            onClick={() => { if (shareable) setSharedSnapshot(shareable); }}>
            <Icon name="share" />
          </button>
        )}
      </div>
      <div className="movement-heading">
        <span>PRICE PERFORMANCE</span>
        <details className="movement-info">
          <summary aria-label="About price performance">
            <Icon name="info" />
          </summary>
          <div>
            <p>
              Price change since this trend first started. Each market and timeframe has its own starting point.
            </p>
            {reference && <p>Confirmed {date} at {new Intl.NumberFormat("en-US", { maximumSignificantDigits: 10 }).format(reference.price)} USDT.</p>}
            {reference?.recovered && <p>This starting point was recovered from completed candles.</p>}
            {reference?.direct && <p>Shared history is reconnecting. This result uses the completed market data available here and may differ from the shared record.</p>}
            <p>The percentage and timer stop when the reading changes to No confirmed trend or the opposite direction. The completed result appears in Recent changes. Every new confirmed trend starts a fresh percentage and timer, including a return to the same direction. This is price movement, not a trade return.</p>
          </div>
        </details>
      </div>
      <div className="movement-values">
        {available && reference ? (
          <>
            <span className={`movement-percentage ${tone}`}>
              {percentage ?? "Price delayed"}
            </span>
            <span className="movement-elapsed">
              <Icon name="clock" />
              <time
                aria-label="Elapsed time since confirmation"
                title={`Confirmed ${date}`}
                dateTime={`PT${Math.max(0, Math.floor((now - reference.recordedAt) / 1000))}S`}
              >
                {elapsedSince(reference.recordedAt, now)}
              </time>
            </span>
            {recording?.status === "saving" && (
              <span className="movement-save-status">Saving…</span>
            )}
            {recording?.status === "unsaved" && (
              <span className="movement-save-status pending">
                Not saved yet · retrying
              </span>
            )}
          </>
        ) : (
          <span
            className={
              unmeasured ? "movement-percentage neutral" : "movement-empty"
            }
          >
            {unmeasured ? "UNMEASURED" : empty}
          </span>
        )}
      </div>
      {sharedSnapshot && <PerformanceShareDialog snapshot={sharedSnapshot} username={accountName || "Username"} onClose={() => setSharedSnapshot(null)} />}
    </section>
  );
}
