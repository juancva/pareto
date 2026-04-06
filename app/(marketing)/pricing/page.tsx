import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/marketing-placeholder";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Pricing for Blueprint.",
  robots: { index: false, follow: false },
};

export default function PricingPage() {
  return (
    <MarketingPlaceholder
      title="Pricing"
      description="We're working on this page. Check back soon."
    />
  );
}
