import type { Metadata } from "next";
import { PrivacyContent } from "../../components/legal-content";
export const metadata: Metadata = { title: "Privacy Policy · Sentinel" };
export default function Page() { return <PrivacyContent />; }
