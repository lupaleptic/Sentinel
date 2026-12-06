import type { Metadata } from "next";
import { PricingView, DEFAULT_PRICING } from "../../components/pricing-view";
export const metadata: Metadata = { title: "Pricing · Sentinel" };
// The web preview has no accounts: every button opens the dashboard.
export default function Pricing() { return <PricingView plans={DEFAULT_PRICING} startHref={() => "/"} />; }
