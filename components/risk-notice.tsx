export function RiskNotice() {
  return (
    <div className="risk-copy">
      <section>
        <h3>Market information only</h3>
        <p>
          Sentinel displays public futures-market prices and calculated market
          conditions. Uptrend, Downtrend and No Confirmed Trend describe the
          selected market and timeframe. Confirmed readings use completed candles. Early readings can change while a candle is open. They are not predictions or
          recommendations to buy, sell or hold.
        </p>
      </section>
      <section>
        <h3>How the states work</h3>
        <p>
          Sentinel compares EMA 5 with the Bollinger middle line (SMA 20) and the MACD line (EMA 5 minus EMA 24) with 0. Both must agree for a trend. The main trend updates only when a candle closes; when the checks disagree, the direction is unclear.
        </p>
        <p>Live means the current candle is still open. Closed means that candle has finished. Early readings do not change a saved confirmation or its starting price.</p>
        <p>Price performance starts when an uptrend or downtrend is confirmed. It ends when the reading changes to No confirmed trend or the opposite direction. Every new confirmed trend starts a fresh result. Older changes can be recovered from completed candles and are labelled in history.</p>
      </section>
      <section>
        <h3>Virtual-asset risk</h3>
        <p>
          Crypto is highly volatile and may lose all value. You may lose all
          amounts invested. Prices and indicator calculations can be delayed,
          incomplete or incorrect. The displayed price is a futures-market
          reference, not a universal or executable price.
        </p>
      </section>
      <section>
        <h3>Regulatory status</h3>
        <p>
          Sentinel is not licensed or regulated by the Dubai Virtual Assets
          Regulatory Authority. It does not provide financial, investment, legal
          or tax advice, execute trades, hold assets, or assess whether an asset
          is suitable for you.
        </p>
      </section>
      <section>
        <h3>Accounts and privacy</h3>
        <p>
          Sign-in is handled by a secure identity provider. Sentinel receives the
          verified identity needed to display your account, including your email and
          optional name. It does not receive your password, exchange
          credentials, holdings or trade history. Market, timeframe and preview
          preferences are saved in this browser. Hosting and data providers may
          process technical request information under their own policies.
        </p>
      </section>
      <section>
        <h3>Preview features</h3>
        <p>
          Membership selection is a feature preview, not a purchase or
          subscription. No payment is taken. Social Pulse requires a connected
          provider for live values. Explicitly enabled sample values are labeled
          and do not affect the market state.
        </p>
      </section>
      <section>
        <h3>Use</h3>
        <p>
          Use the app only if you are 18 or older and permitted to access
          virtual-asset information in your jurisdiction. Make independent
          decisions and seek professional advice where appropriate. The service
          is provided without warranties to the fullest extent permitted by law.
        </p>
      </section>
      <div className="source-links">
        <a href="https://rulebooks.vara.ae/" target="_blank" rel="noreferrer">
          VARA rulebooks ↗
        </a>
      </div>
    </div>
  );
}
