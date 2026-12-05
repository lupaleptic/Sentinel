"use client";

import { STATIC_EDITION } from '../lib/edition';
import { Icon } from "./primitives";

export function TrainingPage({ onOverview }: { onOverview: () => void }) {
  return (
    <div className="page-inner">
      <header className="page-heading">
        <h1>Training</h1>
        <p>Learn to read Sentinel, one part of the dashboard at a time.</p>
      </header>
      <div className="guide-grid">
        <section className="page-card guide-start">
          <span className="guide-step">01 / Start here</span>
          <h2>Choose a market. Set your timeframe.</h2>
          <p>Select a futures market from Markets, then choose a timeframe. The selector runs from 1M to 1D. M means minutes, H means hours, and D means days.</p>
          <p>Each timeframe has its own reading. A market can show different directions across different timeframes.</p>
          <button className="secondary-button" onClick={onOverview}>Open market overview <Icon name="arrow" /></button>
        </section>
        <section className="page-card">
          <span className="guide-step">02 / Read the state</span>
          <h2>A square for every timeframe.</h2>
          <ul className="state-key">
            <li><i className="trend-key up" /><div><strong>Uptrend</strong><p>EMA 5 is above the Bollinger middle line and the MACD line is above 0.</p></div></li>
            <li><i className="trend-key down" /><div><strong>Downtrend</strong><p>EMA 5 is below the Bollinger middle line and the MACD line is below 0.</p></div></li>
            <li><i className="trend-key undecided" /><div><strong>No confirmed trend</strong><p>The two checks disagree.</p></div></li>
            <li><i className="trend-key unavailable" /><div><strong>Unavailable</strong><p>The reading is loading, delayed, or unavailable.</p></div></li>
          </ul>
        </section>
        <section className="page-card">
          <span className="guide-step">03 / Look at the checks</span>
          <h2>Two checks. Both must agree.</h2>
          <p>Signal intelligence shows how far EMA 5 is from the Bollinger middle line (the 20-candle average) and where the MACD line (EMA 5 minus EMA 24) sits against 0.</p>
          <p>Momentum, under the direction, shows whether the smaller timeframes agree with it. The nearest smaller timeframe counts most. When they turn against the trend, momentum eases.</p>
        </section>
        <section className="page-card">
          <span className="guide-step">04 / Follow the candle</span>
          <h2>Live and Closed.</h2>
          <p>Live means the current candle is still open. An early reading may appear when its direction differs from the confirmed trend. It can still change.</p>
          <p>Closed means that candle has finished. The main trend uses completed candles. A new confirmation starts a saved record that later price changes cannot rewrite.</p>
        </section>
        <section className="page-card guide-wide">
          <span className="guide-step">05 / Follow price performance</span>
          <h2>A reference price and a timer.</h2>
          <p>Price performance measures the price change since a trend was confirmed. Every market and timeframe has its own starting point. The percentage, timer, history and share card use the same saved record.</p>
          <p>The percentage and timer stop when the reading changes to No confirmed trend or the opposite direction. The completed result appears in Recent changes. Every new confirmed trend starts a fresh result, including a return to the same direction. Missed changes can be recovered from completed candles and are labelled as recovered.</p>
          <p>UNMEASURED means there is no active confirmed trend. Completed results remain in Recent changes. The percentage measures price movement, not a trade return.</p>
        </section>
      </div>
    </div>
  );
}

export function AboutPage({ onNotice }: { onNotice: () => void }) {
  return (
    <div className="page-inner about-page">
      <header className="page-heading">
        <h1>About Sentinel</h1>
        <p>A clearer view of market conditions.</p>
      </header>
      <section className="page-card about-intro">
        <h2>See the state. Understand the conditions.</h2>
        <p>Sentinel reads futures-market candles with one simple rule: EMA 5 against the Bollinger middle line, and the MACD line against 0. When both point the same way, that is the trend. Compare timeframes and see how the smaller ones line up.</p>
      </section>
      <div className="guide-grid about-details">
        <section className="page-card">
          <h2>Market data</h2>
          <p>Prices are quoted in USDT for perpetual futures and refresh about every 10 seconds. Confirmed trends use completed candles. Early readings show changes that are still developing. The 12-hour timeframe combines three consecutive 4-hour candles, aligned to UTC.</p>
        </section>
        <section className="page-card">
          <h2>Social Pulse</h2>
          <p>Activity and sentiment add a view of the conversation around a market. Live values require a connected provider. Sample data can be enabled in Settings for exploring the interface.</p>
        </section>
      </div>
      <section className="page-card about-notice">
        <div><h2>Market information only.</h2><p>Not a forecast or recommendation. Read the risk and data notice for methodology, limitations, and privacy information.</p></div>
        <button className="secondary-button" onClick={onNotice}>Risk &amp; data notice <Icon name="arrow" /></button>
      </section>
    </div>
  );
}

export function HelpPage({ onSettings, onRetry }: { onSettings: () => void; onRetry: () => void }) {
  return (
    <div className="page-inner help-page">
      <header className="page-heading"><h1>Help</h1><p>Answers to common questions about your readings and workspace.</p></header>
      <div className="help-layout">
        <section className="page-card help-questions" aria-label="Common questions">
          <details open><summary>Why is my reading delayed?</summary><p>Sentinel checks the futures feed about every 10 seconds and reconnects automatically. Check your connection, then retry the market feed. A grey timeframe square means a current reading is unavailable.</p></details>
          {!STATIC_EDITION && <details><summary>Why is a timeframe locked?</summary><p>Starter includes 1H, 4H, 12H, and 1D. Plus and Pro include all timeframes. Explore membership previews in Settings. Changing a preview does not make a purchase.</p></details>}
          <details><summary>Why does price performance show UNMEASURED?</summary><p>There is no active confirmed trend. The previous result ends when the reading changes to No confirmed trend and remains in Recent changes. A new confirmed uptrend or downtrend starts a fresh percentage and timer.</p></details>
          <details><summary>Why is no price reference available?</summary><p>A trend may have started before the available history. Sentinel waits for a known confirmation rather than inventing a starting point. If the history service is delayed, it retries automatically.</p></details>
          <details><summary>Why is Social Pulse empty?</summary><p>{STATIC_EDITION ? "Social Pulse is not part of the web preview. It comes with the full release." : "Social Pulse is available in the Pro preview. Live values require a connected provider. Settings also includes sample values for exploring the interface."}</p></details>
          <details><summary>Where are my preferences saved?</summary><p>Your selected market, timeframe, and membership preview are saved in this browser when browser storage is available. The sample Social Pulse toggle resets when the page reloads.</p></details>
          <details><summary>Does Closed mean the reading is fixed?</summary><p>Closed means that candle has finished. Its confirmed record stays unchanged. Later candles can confirm a new state, while live prices continue to move.</p></details>
        </section>
        <aside className="help-actions">
          <section className="page-card"><h2>Reconnect your reading</h2><p>Retry the selected market feed and return to the overview.</p><button className="secondary-button" onClick={onRetry}><Icon name="refresh" />Retry market feed</button></section>
          <section className="page-card"><h2>Manage your workspace</h2><p>Change the membership preview or Social Pulse options.</p><button className="secondary-button" onClick={onSettings}>Open Settings <Icon name="arrow" /></button></section>
        </aside>
      </div>
    </div>
  );
}
