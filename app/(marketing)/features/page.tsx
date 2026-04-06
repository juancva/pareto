import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/marketing-placeholder";

export const metadata: Metadata = {
  title: "Features",
  description: "Features overview for Blueprint.",
  robots: { index: false, follow: false },
};

export default function FeaturesPage() {
  return (
    <MarketingPlaceholder
      title="Features"
      description="We're working on this page. Check back soon."
    />
  );
}
