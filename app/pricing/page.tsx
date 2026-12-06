import type { Metadata } from "next";
import { PricingView, DEFAULT_PRICING, type PricingPlan } from "../../components/pricing-view";
import { listPlans } from "../../db/admin-store";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pricing · Sentinel" };
export default async function Pricing() {
  // Live prices and limits from Admin → Plans; enabled plans only.
  const stored = (await listPlans().catch(() => [])).filter((p) => p.enabled);
  const plans: PricingPlan[] = DEFAULT_PRICING.map((d) => {
    const p = stored.find((s) => s.id === d.id);
    return p ? { id: d.id, priceCents: p.priceCents, marketLimit: p.marketLimit, timeframes: p.timeframes } : d;
  }).filter((d) => !stored.length || stored.some((s) => s.id === d.id));
  return <PricingView plans={plans} startHref={(plan) => `/login?return_to=${encodeURIComponent(`/account?plan=${plan}`)}`} />;
}
