"use client";

import {
  STARTER_TIMEFRAMES,
  PLUS_PRO_TIMEFRAMES,
  TF_LABEL,
  type Timeframe,
} from "../lib/config";
import { type IndicatorState } from "../lib/signals";
import type { Candle } from "../lib/market-data";
import { useMarketFeed } from "../hooks/use-market-feed";
import { Icon } from "./primitives";
import { useEffect } from "react";

type StateReport = (symbol: string, timeframe: Timeframe, state: IndicatorState, candles?: Candle[]) => void;

import {useRuntime,marketAllowed} from './runtime-provider';

type ButtonProps = {
  timeframe: Timeframe;
  selected?: boolean;
  locked: boolean;
  onClick: () => void;
};

function TimeframeButton({
  timeframe,
  selected = false,
  locked,
  onClick,
  state,
  loading,
}: ButtonProps & { state: IndicatorState; loading: boolean }) {
  const tone =
    state === "UPTREND"
      ? "up"
      : state === "DOWNTREND"
        ? "down"
        : state === "NO CONFIRMED TREND"
          ? "undecided"
          : "unavailable";
  const label =
    state === "UPTREND"
      ? "Uptrend"
      : state === "DOWNTREND"
        ? "Downtrend"
        : state === "NO CONFIRMED TREND"
          ? "No confirmed trend"
          : loading
            ? "Connecting"
            : "Data unavailable or delayed";
  const description = `${TF_LABEL[timeframe]}: ${label}${locked ? ". Not included in your access" : ""}`;
  return (
    <button
      type="button"
      className={`timeframe-button ${selected ? "is-selected" : ""}`}
      aria-pressed={selected}
      aria-label={description}
      title={description}
      onClick={onClick}
    >
      <i className={`timeframe-dot ${tone}`} aria-hidden="true" />
      <span>{TF_LABEL[timeframe]}</span>
      {locked && <Icon name="lock" />}
    </button>
  );
}

function LiveTimeframeButton({
  symbol,
  onState,
  ...props
}: ButtonProps & { symbol: string; onState?: StateReport }) {
  // Overview readings must not start or reset the selected chart's performance recording.
  const feed = useMarketFeed(symbol, props.timeframe, { recordLive: false });
  const state = feed.state;
  const candles = feed.data?.candles;
  useEffect(() => { onState?.(symbol, props.timeframe, state, candles); }, [onState, symbol, props.timeframe, state, candles]);
  return <TimeframeButton {...props} state={state} loading={feed.loading} />;
}

/** Reports the selected and locked timeframes' states (the live buttons report their own). */
function StateReports({ symbol, selected, selectedState, selectedCandles, lockedKey, onState }: {
  symbol: string; selected: Timeframe; selectedState: IndicatorState; selectedCandles?: Candle[]; lockedKey: string; onState: StateReport;
}) {
  useEffect(() => { onState(symbol, selected, selectedState, selectedCandles); }, [onState, symbol, selected, selectedState, selectedCandles]);
  useEffect(() => {
    for (const tf of lockedKey ? lockedKey.split(",") as Timeframe[] : []) onState(symbol, tf, "UNAVAILABLE");
  }, [onState, symbol, lockedKey]);
  return null;
}

export function TimeframeButtons({
  symbol,
  selected,
  selectedState,
  selectedCandles,
  loading,
  onSelect,
  onLocked,
  onState,
}: {
  symbol: string;
  selected: Timeframe;
  selectedState: IndicatorState;
  selectedCandles?: Candle[];
  loading: boolean;
  onSelect: (timeframe: Timeframe) => void;
  onLocked: () => void;
  /** Reports each timeframe's confirmed state (feeds the momentum scale). */
  onState?: StateReport;
}) {
  const catalog=useRuntime();
  function button(timeframe: Timeframe) {
    const locked = !marketAllowed(catalog,symbol,timeframe);
    const props: ButtonProps = {
      timeframe,
      locked,
      onClick: () => (locked ? onLocked() : onSelect(timeframe)),
    };
    return timeframe === selected || locked ? (
      <TimeframeButton
        key={`${symbol}:${timeframe}`}
        {...props}
        selected={timeframe === selected}
        state={locked ? "UNAVAILABLE" : selectedState}
        loading={!locked && loading}
      />
    ) : (
      <LiveTimeframeButton
        key={`${symbol}:${timeframe}`}
        {...props}
        symbol={symbol}
        onState={onState}
      />
    );
  }
  const lockedKey = PLUS_PRO_TIMEFRAMES.concat(STARTER_TIMEFRAMES).filter(tf => !marketAllowed(catalog, symbol, tf)).join(",");
  return (
    <div
      className="timeframe-buttons"
      role="group"
      aria-label="Chart timeframe"
    >
      <div
        className="timeframe-group"
        role="group"
        aria-label="Timeframes included in all plans"
      >
        {STARTER_TIMEFRAMES.map((tf) => button(tf))}
      </div>
      <span className="timeframe-divider" aria-hidden="true" />
      <div
        className="timeframe-group"
        role="group"
        aria-label="Plus and Pro timeframes"
      >
        {PLUS_PRO_TIMEFRAMES.map((tf) => button(tf))}
      </div>
      {onState && <StateReports symbol={symbol} selected={selected} selectedState={selectedState} selectedCandles={selectedCandles} lockedKey={lockedKey} onState={onState} />}
    </div>
  );
}
