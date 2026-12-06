import Link from "next/link";
import { Brand, Icon } from "./primitives";
import { LegalLinks } from "./legal-page";
import { STARTER_TIMEFRAMES, TIMEFRAMES, TF_LABEL, PAIRS, type Timeframe } from "../lib/config";

export type PricingPlan = { id: "Starter" | "Plus" | "Pro"; priceCents: number; marketLimit: number | null; timeframes: Timeframe[] };

export const DEFAULT_PRICING: PricingPlan[] = [
  { id: "Starter", priceCents: 1000, marketLimit: 5, timeframes: STARTER_TIMEFRAMES },
  { id: "Plus", priceCents: 4900, marketLimit: 20, timeframes: TIMEFRAMES },
  { id: "Pro", priceCents: 7900, marketLimit: null, timeframes: TIMEFRAMES },
];

const BLURB: Record<PricingPlan["id"], string> = {
  Starter: "The big picture for position and swing traders.",
  Plus: "Every timeframe, down to 3 minutes, for active traders.",
  Pro: "Every market and every timeframe, without limits.",
};

const frames = (list: Timeframe[]) => TIMEFRAMES.filter((tf) => list.includes(tf)).map((tf) => TF_LABEL[tf]).join(" · ");

/** `startHref` is where a plan's button goes: sign-in on the server, the app in the preview. */
export function PricingView({ plans, startHref }: { plans: PricingPlan[]; startHref: (plan: PricingPlan["id"]) => string }) {
  return (
    <main className="auth-page pricing-page">
      <header className="auth-header">
        <Link href="/" aria-label="Sentinel dashboard"><Brand /></Link>
        <Link href="/" className="text-link">Explore the dashboard <Icon name="arrow" /></Link>
      </header>
      <section className="pricing-main">
        <p className="eyebrow">Sentinel / Pricing</p>
        <h1>Know the trend on every timeframe.</h1>
        <p className="pricing-intro">Live trend readings for {PAIRS.length} USDT perpetual futures markets, from the 3-day view down to 3 minutes. Every account starts with a free 7-day Starter trial. Cancel anytime.</p>
        <div className="pricing-grid">
          {plans.map((plan) => (
            <article key={plan.id} className={`pricing-card ${plan.id === "Plus" ? "is-featured" : ""}`}>
              {plan.id === "Plus" && <span className="pricing-badge">Most popular</span>}
              <h2>{plan.id}</h2>
              <p className="pricing-blurb">{BLURB[plan.id]}</p>
              <p className="pricing-price"><strong>${(plan.priceCents / 100).toFixed(0)}</strong><span>/ month</span></p>
              <ul>
                <li>{plan.marketLimit === null || plan.marketLimit >= PAIRS.length ? `All ${PAIRS.length} markets` : `Up to ${plan.marketLimit} markets`}</li>
                <li>{frames(plan.timeframes)}</li>
                <li>Live trend, strength and price performance</li>
                <li>Trend history and shareable performance cards</li>
              </ul>
              <Link className={plan.id === "Plus" ? "primary-button" : "secondary-button"} href={startHref(plan.id)}>
                {plan.id === "Starter" ? "Start free trial" : `Choose ${plan.id}`}
              </Link>
            </article>
          ))}
        </div>
        <p className="pricing-note">Prices in US dollars, billed monthly through Stripe. Sentinel shows market information only. It is not financial advice and never places trades.</p>
        <LegalLinks />
      </section>
    </main>
  );
}
