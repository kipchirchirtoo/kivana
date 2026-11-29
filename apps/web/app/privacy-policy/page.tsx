import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { PRIVACY } from "@/lib/legal";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Kivana Care collects, uses and protects your personal information under Kenya's Data Protection Act, 2019.",
  alternates: { canonical: "/privacy-policy" },
};

export default async function PrivacyPage() {
  return <LegalPage doc={PRIVACY} s={await getSettings()} other={{ href: "/terms", label: "Read our Terms" }} />;
}
